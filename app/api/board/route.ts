import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { database, authenticate, directory, findSociety, joinedSocieties, lifetime, pages, revoke, viewer } from "@/lib/database";
import { societySlug, type CommentVote, type Post, type Reply } from "@/lib/board";
import { wardenQuestions } from "@/lib/warden-questions";
import { score } from "@/lib/warden-model.mjs";
import weights from "@/lib/warden-weights.json";
import { attachmentLimit, storageAttachment } from "@/lib/thread-media";

const cookie = "fs_session";
const fail = (error:string, status=400) => NextResponse.json({error},{status});
const json = (data:unknown) => NextResponse.json(data,{headers:{"Cache-Control":"private, no-store"}});
const tokenFor = (req: NextRequest) => req.cookies.get(cookie)?.value ?? "";

const unavailable = () => fail("Supabase is unavailable. Please try again later.",503);
const valid = (value:unknown,max:number) => typeof value==="string" && value.trim().length>0 && value.length<=max;

export async function GET(req:NextRequest) {
  try {
    const db = database();
    const params = req.nextUrl.searchParams;
    if (params.has("session")) return json(await viewer(db,tokenFor(req)));
    if (params.has("memberships")) {
      const username = await viewer(db,tokenFor(req));
      return username ? json(await joinedSocieties(db,username)) : fail("Log in to view memberships.",401);
    }
    const application = params.get("warden");
    if (application) {
      const username = await viewer(db,tokenFor(req));
      if (!username) return fail("Log in to view your application.",401);
      const {data} = await db.from("fs_warden_applications").select("submitted_at,status")
        .eq("society",application).eq("applicant",username).maybeSingle().throwOnError();
      return json(data);
    }
    const id = params.get("thread");
    if (id) {
      const {data:thread} = await db.from("fs_threads").select("*").eq("id",id).maybeSingle().throwOnError();
      if (!thread) return fail("Thread not found",404);
      const society = await findSociety(thread.channel);
      const username = await viewer(db,tokenFor(req));
      const canModerate = society?.wardens.some(w=>w.username===username) ?? false;
      if (thread.removed && !canModerate) return fail("Thread not found",404);
      const [rows, viewerVotes] = await Promise.all([
        pages<Reply>((a,b)=>db.from("fs_replies")
          .select("id,parent_id,content,created_at,removed,username,legacy_author,vote_score,edited_at,deleted_at")
          .eq("thread_id",id).order("created_at").order("id").range(a,b)),
        username ? pages<{reply_id:string;value:CommentVote}>((a,b)=>db.from("fs_comment_votes")
          .select("reply_id,value,reply:fs_replies!inner(thread_id,removed)")
          .eq("username",username).eq("reply.thread_id",id).eq("reply.removed",false).is("reply.deleted_at",null)
          .order("reply_id").range(a,b)) : [],
      ]);
      const votes = new Map(viewerVotes.map(vote=>[vote.reply_id,vote.value]));
      // Keep removed ancestors as placeholders only where needed to preserve a visible branch.
      const byId = new Map(rows.map(reply=>[reply.id,reply]));
      const visible = (reply:Reply)=>!reply.deleted_at && (canModerate || !reply.removed);
      const kept = new Set(rows.filter(visible).map(reply=>reply.id));
      for (const reply of rows) {
        if (!visible(reply)) continue;
        let parent = reply.parent_id;
        while (parent && !kept.has(parent)) {
          kept.add(parent);
          parent = byId.get(parent)?.parent_id ?? null;
        }
      }
      const replies = rows.filter(reply=>kept.has(reply.id)).map(reply=>!visible(reply)
        ? {id:reply.id,parent_id:reply.parent_id,removed:reply.removed,deleted_at:reply.deleted_at,content:"",username:null,created_at:"",vote_score:0}
        : {...reply,viewer_vote:votes.get(reply.id) ?? 0});
      const bans = canModerate ? await pages<{username:string}>((a,b)=>db.from("fs_society_bans")
        .select("username").eq("society",thread.channel).order("username").range(a,b)) : [];
      const publicThread = thread.deleted_at ? {...thread,username:null,legacy_author:null,signal:0,noise:0} : thread;
      return json({thread:publicThread,replies,society,bans:bans.map(b=>b.username)});
    }
    const channel = params.get("channel");
    const homeUser = !channel && params.has("home") ? await viewer(db,tokenFor(req)) : null;
    if (!channel && params.has("home") && !homeUser) return fail("Log in to view your home feed.",401);
    const homeSocieties = homeUser ? await joinedSocieties(db,homeUser) : null;
    if (homeSocieties?.length===0) return json([]);
    const active = new Set(homeSocieties ?? (await directory()).map(s=>s.slug));
    if (channel && !active.has(channel)) return fail("Society not found",404);
    const removed = params.has("removed");
    if (removed) {
      const society = channel ? await findSociety(channel) : null;
      const username = await viewer(db,tokenFor(req));
      if (!society?.wardens.some(w=>w.username===username)) return fail("Warden access required.",403);
    }
    const readPosts = (slugs:string[]|null)=>pages<Post & {fs_replies:{count:number}[]}>((a,b)=>{
      const query = db.from("fs_threads")
        .select("id,channel,title,excerpt,is_explicit,media_url,media_urls,created_at,username,legacy_author,signal,noise,locked,pinned,removed,fs_replies(count)")
        .eq("removed",removed).is("deleted_at",null).eq("fs_replies.removed",false).is("fs_replies.deleted_at",null)
        .order("created_at",{ascending:false}).order("id").range(a,b);
      if (channel) return query.eq("channel",channel);
      return slugs ? query.in("channel",slugs) : query;
    });
    const posts = [];
    if (homeSocieties) {
      // Keep each PostgREST URL bounded even when an account joins many societies.
      for (let offset=0;offset<homeSocieties.length;offset+=100) {
        posts.push(...await readPosts(homeSocieties.slice(offset,offset+100)));
      }
      posts.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at) || a.id.localeCompare(b.id));
    } else posts.push(...await readPosts(null));
    return json(posts.filter(post=>active.has(post.channel)).map(({fs_replies,...post})=>({...post,replies:fs_replies[0]?.count ?? 0})));
  } catch { return unavailable(); }
}

let hashing = 0;
const attempts = new Map<string,number[]>();
export async function POST(req:NextRequest) {
  try { return await write(req); } catch { return unavailable(); }
}

async function write(req:NextRequest) {
  const origin = req.headers.get("origin");
  if ((origin && origin !== req.nextUrl.protocol+"//"+req.headers.get("host")) ||
      req.headers.get("content-type") !== "application/json") return fail("Invalid request",403);
  const data = await req.json().catch(()=>null);
  if (!data || typeof data.action !== "string") return fail("Invalid request");
  const db = database();
  const previous = tokenFor(req);
  const {action,password} = data;
  if (action === "logout") {
    await revoke(db,previous);
    const res = json(null);
    res.cookies.delete(cookie);
    return res;
  }
  if (action === "login" || action === "register") {
    const name = String(data.name).trim().toLowerCase();
    if (typeof data.name !== "string" || !/^[a-z0-9_]{3,24}$/.test(name) || name === "anonymous")
      return fail("Choose 3–24 letters, numbers or underscores. Anonymous is reserved.");
    if (typeof password !== "string" || password.length < 10 || password.length > 128)
      return fail("Use a password of 10–128 characters.");
    const now = Date.now();
    const recent = (attempts.get(name) ?? []).filter(t=>now-t<60000);
    if (recent.length >= 6 || hashing >= 2) return fail("Try again in a minute.",429);
    if (attempts.size > 5000) attempts.delete(attempts.keys().next().value!);
    attempts.set(name,[...recent,now]);
    hashing++;
    try {
      const token = await authenticate(db,action==="register",name,password,previous);
      if (!token) return fail(action==="register" ? "Username taken." : "Incorrect username or password.",401);
      const res = json(name);
      res.cookies.set(cookie, token, {httpOnly:true, sameSite:"lax", path:"/", maxAge:lifetime, secure:req.nextUrl.protocol==="https:"});
      return res;
    } finally { hashing--; }
  }
  const username = await viewer(db,previous);
  if (action==="edit-thread" || action==="delete-thread") {
    if (!username) return fail("Log in to manage your threads.",401);
    if (data.username!==username) return fail("Your session changed. Refresh to continue.",409);
    if (!valid(data.thread,100)) return fail("Invalid thread.");
    const editing = action==="edit-thread";
    const {title,excerpt,body_text} = data;
    if (editing && (!valid(title,180) || !valid(excerpt,2000) ||
        typeof body_text!=="string" || body_text.length>50000)) return fail("Check the title, summary and text lengths.");
    const now = new Date().toISOString();
    const update = editing ? {title:title.trim(),excerpt:excerpt.trim(),body_text,edited_at:now}
      : {title:"Thread deleted",excerpt:"",body_text:"",media_url:null,media_urls:[],edited_at:null,
        deleted_at:now,locked:true,pinned:false};
    let query = db.from("fs_threads").update(update).eq("id",data.thread)
      .eq("username",username).is("deleted_at",null);
    if (editing) query = query.eq("removed",false);
    const {data:changed} = await query.select("id,title,excerpt,body_text,edited_at,deleted_at,media_url,media_urls,locked,pinned")
      .maybeSingle().throwOnError();
    if (!changed) return fail("Thread unavailable or it does not belong to you.",404);
    return json(changed);
  }
  if (action==="edit-comment" || action==="delete-comment") {
    if (!username) return fail("Log in to manage your comments.",401);
    if (data.username!==username) return fail("Your session changed. Refresh to continue.",409);
    if (typeof data.thread!=="string" || !data.thread || data.thread.length>100 ||
        typeof data.reply!=="string" || !data.reply || data.reply.length>100) return fail("Invalid comment.");
    const editing = action==="edit-comment";
    const content = typeof data.content==="string" ? data.content.trim() : "";
    if (editing && (!content || content.length>10000)) return fail("Write a comment of 1–10,000 characters.");
    const now = new Date().toISOString();
    const update = editing ? {content,edited_at:now} : {content:"",deleted_at:now,edited_at:null};
    let query = db.from("fs_replies").update(update).eq("thread_id",data.thread)
      .eq("id",data.reply).eq("username",username).is("deleted_at",null);
    if (editing) query = query.eq("removed",false);
    const {data:changed} = await query.select("id,content,edited_at,deleted_at").maybeSingle().throwOnError();
    if (!changed) return fail("Comment unavailable or it does not belong to you.",404);
    return json(changed);
  }
  if (action==="comment-vote") {
    if (!username) return fail("Log in to vote on comments.",401);
    if (data.username!==username) return fail("Your session changed. Refresh to continue.",409);
    if (typeof data.thread!=="string" || !data.thread || data.thread.length>100 ||
        typeof data.reply!=="string" || !data.reply || data.reply.length>100 ||
        ![-1,0,1].includes(data.value)) return fail("Invalid comment vote.");
    const {data:voteScore,error} = await db.rpc("fs_set_comment_vote",{
      thread_key:data.thread,comment_key:data.reply,voter:username,direction:data.value,
    });
    if (error?.code==="PT404") return fail("Comment unavailable.",404);
    if (error) throw error;
    return json({vote_score:voteScore,viewer_vote:data.value});
  }
  if (action === "membership") {
    if (!username) return fail("Log in to join societies.",401);
    if (data.username!==username) return fail("Your session changed. Refresh to continue.",409);
    if (typeof data.society!=="string" || data.society.length>32 || typeof data.joined!=="boolean")
      return fail("Invalid society membership.");
    if (!await findSociety(data.society)) return fail("Society not found.",404);
    if (data.joined) {
      await db.from("fs_society_memberships").upsert({username,society:data.society},{ignoreDuplicates:true}).throwOnError();
    } else {
      await db.from("fs_society_memberships").delete().eq("username",username).eq("society",data.society).throwOnError();
    }
    return json(data.joined);
  }
  if (action === "review-warden") {
    if (!username || data.username!==username) return fail("Admin session required.",403);
    if (typeof data.id !== "string" || !/^[0-9a-f-]{36}$/i.test(data.id) ||
        !["approved","rejected"].includes(data.decision)) return fail("Invalid review.");
    const {data:decision,error} = await db.rpc("fs_review_warden",{application_id:data.id,reviewer:username,decision:data.decision});
    if (error?.code==="PT403") return fail("Admin access required.",403);
    if (error?.code==="PT404") return fail("Application not found.",404);
    if (error?.code==="PT409") return fail("This application has already been reviewed.",409);
    if (error) throw error;
    return json(decision);
  }
  if (action === "apply-warden") {
    if (!username) return fail("Log in to apply.",401);
    if (data.username !== username) return fail("Your session changed. Refresh to continue.",409);
    if (typeof data.society !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.society) ||
        data.society.length > 32) return fail("Invalid society.");
    const society = await findSociety(data.society);
    if (!society) return fail("Society not found.",404);
    if (society.wardens.some(warden=>warden.username===username)) return fail("You are already a Warden here.",409);
    const questions = wardenQuestions(society.slug,society.founder===null);
    const answers: Record<string,string> = {};
    for (const {id} of questions) {
      const response = data.answers?.[id];
      if (typeof response !== "string" || response.trim().length < 60 || response.length > 2400)
        return fail("Write 60–2,400 characters for every answer.");
      answers[id] = response.trim();
    }
    const criteria = questions.map(({id})=>{
      const result = score(answers[id],weights.models[id]);
      return {id,score:result.evidence >= 5 ? Math.round(result.score) : null};
    });
    const {data:receipt,error} = await db.from("fs_warden_applications")
      .insert({society:society.slug,applicant:username,questions,answers,
        evaluation:{version:weights.version,criteria,requiresHumanReview:true}})
      .select("submitted_at,status").single();
    if (error?.code === "23505") return fail("You already applied to this society.",409);
    if (error) throw error;
    return json(receipt);
  }
  if (action === "society") {
    if (!username) return fail("Log in to create a society.",401);
    if (data.username!==username) return fail("Your session changed. Refresh before creating a society.",409);
    const slug = typeof data.name === "string" ? societySlug(data.name) : "";
    if (slug.length < 3 || slug.length > 32 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
      return fail("Use 3–32 letters, digits or single hyphens.");
    // Keep retired discussions separate from newly founded societies.
    const {data:existing} = await db.from("fs_threads").select("id").eq("channel",slug).limit(1).throwOnError();
    if (existing.length) return fail("That society name is reserved.",409);
    const {error} = await db.from("fs_societies").insert({slug,founder:username});
    if (error?.code === "23505") return fail("That society already exists.",409);
    if (error) throw error;
    return json(slug);
  }
  if (action !== "vote" && data.username !== username) return fail("Your session changed. Refresh before posting.",409);
  const created = new Date().toISOString();
  const id = randomBytes(8).toString("hex");
  if (action==="thread") {
    const {channel,title,excerpt,body_text,media_url,media_urls,is_explicit} = data;
    if (!valid(channel,32) || !await findSociety(channel) || !valid(title,180) || !valid(excerpt,2000) ||
      typeof body_text!=="string" || body_text.length>50000) return fail("Check the society, title and text lengths.");
    if (media_url && (typeof media_url!=="string" || !media_url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL+"/storage/v1/object/public/evidence-vault/"))) return fail("Invalid attachment");
    const attachments = media_urls ?? [];
    if (!Array.isArray(attachments) || attachments.length>attachmentLimit ||
        !attachments.every(url=>typeof url==="string" && storageAttachment(url))) return fail("Invalid attachments.");
    const uniqueAttachments = [...new Set<string>(attachments)];
    const {data:post,error} = await db.from("fs_threads").insert({
      id,channel,title:title.trim(),excerpt:excerpt.trim(),body_text,media_url:uniqueAttachments[0] ?? media_url ?? null,
      ...(uniqueAttachments.length>1 && {media_urls:uniqueAttachments}),
      is_explicit:!!is_explicit,created_at:created,username
    }).select().single();
    if (error?.code==="PT403") return fail("Posting is suspended in this society.",403);
    if (error) throw error;
    return json({...post,replies:0});
  }
  if (!valid(data.thread,100)) return fail("Invalid thread");
  const {data:thread} = await db.from("fs_threads").select("id,channel,locked,removed,deleted_at").eq("id",data.thread).maybeSingle().throwOnError();
  if (!thread) return fail("Thread not found",404);
  const society = await findSociety(thread.channel);
  if (!society) return fail("This discussion is archived.",409);
  if (action==="moderate" || action==="lock") {
    if (!username || !society.wardens.some(w=>w.username===username)) return fail("Warden access required.",403);
    const field = action==="lock" ? "locked" : data.field;
    const value = action==="lock" ? data.locked : data.value;
    if (typeof value!=="boolean") return fail("Invalid moderation action.");
    if (field==="banned") {
      const target = data.target;
      if (typeof target!=="string" || !/^[a-z0-9_]{3,24}$/.test(target) || society.wardens.some(w=>w.username===target))
        return fail("Choose a registered member who is not a Warden of this society.");
      if (value) {
        const {error} = await db.from("fs_society_bans").upsert({society:thread.channel,username:target},{ignoreDuplicates:true});
        if (error?.code==="23503") return fail("Account not found.",404);
        if (error) throw error;
      } else {
        await db.from("fs_society_bans").delete().eq("society",thread.channel).eq("username",target).throwOnError();
      }
    } else if (data.reply!==undefined) {
      if (field!=="removed" || !valid(data.reply,100)) return fail("Invalid reply action.");
      const {data:reply} = await db.from("fs_replies").update({removed:value})
        .eq("thread_id",thread.id).eq("id",data.reply).is("deleted_at",null).select("id").maybeSingle().throwOnError();
      if (!reply) return fail("Reply not found.",404);
    } else {
      if (field!=="locked" && field!=="pinned" && field!=="removed") return fail("Invalid thread action.");
      const {data:changed} = await db.from("fs_threads").update({[field]:value})
        .eq("id",thread.id).is("deleted_at",null).select("id").maybeSingle().throwOnError();
      if (!changed) return fail("Thread unavailable.",404);
    }
    return json(value);
  }
  if (thread.removed || thread.deleted_at) return fail("Thread unavailable.",404);
  if (action==="reply" && valid(data.content,10000)) {
    if (thread.locked) return fail("Replies are locked.",409);
    const parent = data.parent_id;
    if (parent!=null && !valid(parent,100)) return fail("Invalid parent comment.");
    const {data:reply,error} = await db.from("fs_replies").insert({
      id,thread_id:data.thread,content:data.content.trim(),created_at:created,username,parent_id:parent ?? null
    }).select().single();
    if (error?.code==="PT409") return fail("Replies are locked.",409);
    if (error?.code==="PT403") return fail("Posting is suspended in this society.",403);
    if (error?.code==="PT404" || (error?.code==="23503" && parent)) return fail("This comment is unavailable for replies.",404);
    if (error) throw error;
    return json(reply);
  }
  if (action==="vote" && (data.type==="signal" || data.type==="noise")) {
    await db.rpc("fs_vote",{post_id:data.thread,kind:data.type}).throwOnError();
    return json(true);
  }
  return fail("Invalid request");
}
