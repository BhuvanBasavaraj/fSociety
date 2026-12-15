import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { database, authenticate, directory, findSociety, lifetime, pages, revoke, viewer } from "@/lib/database";
import { societySlug, type Post } from "@/lib/board";
import { wardenQuestions } from "@/lib/warden-questions";
import { score } from "@/lib/warden-model.mjs";
import weights from "@/lib/warden-weights.json";

const cookie = "fs_session";
const fail = (error:string, status=400) => NextResponse.json({error},{status});
const json = (data:unknown) => NextResponse.json(data,{headers:{"Cache-Control":"private, no-store"}});
const tokenFor = (req: NextRequest) => req.cookies.get(cookie)?.value ?? "";

const unavailable = () => fail("Supabase is unavailable. Please try again later.",503);

export async function GET(req:NextRequest) {
  try {
    const db = database();
    const params = req.nextUrl.searchParams;
    if (params.has("session")) return json(await viewer(db,tokenFor(req)));
    const application = params.get("warden");
    if (application) {
      const username = await viewer(db,tokenFor(req));
      if (!username) return fail("Log in to view your application.",401);
      const {data} = await db.from("fs_warden_applications").select("submitted_at")
        .eq("society",application).eq("applicant",username).maybeSingle().throwOnError();
      return json(data);
    }
    const id = params.get("thread");
    if (id) {
      const {data:thread} = await db.from("fs_threads").select("*").eq("id",id).maybeSingle().throwOnError();
      if (!thread) return fail("Thread not found",404);
      const replies = await pages((a,b)=>db.from("fs_replies").select("*").eq("thread_id",id)
        .order("created_at").order("id").range(a,b));
      const society = await findSociety(thread.channel);
      return json({thread,replies,society});
    }
    const channel = params.get("channel");
    const active = new Set((await directory()).map(s=>s.slug));
    if (channel && !active.has(channel)) return fail("Society not found",404);
    const posts = await pages<Post & {fs_replies:{count:number}[]}>((a,b)=>{
      const query = db.from("fs_threads")
        .select("id,channel,title,excerpt,is_explicit,created_at,username,legacy_author,signal,noise,locked,fs_replies(count)")
        .order("created_at",{ascending:false}).order("id").range(a,b);
      return channel ? query.eq("channel",channel) : query;
    });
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
      .select("submitted_at").single();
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
  const valid = (s:unknown,max:number) => typeof s==="string" && s.trim().length>0 && s.length<=max;
  if (action==="thread") {
    const {channel,title,excerpt,body_text,media_url,is_explicit} = data;
    if (!valid(channel,32) || !await findSociety(channel) || !valid(title,180) || !valid(excerpt,2000) ||
      typeof body_text!=="string" || body_text.length>50000) return fail("Check the society, title and text lengths.");
    if (media_url && (typeof media_url!=="string" || !media_url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL+"/storage/v1/object/public/evidence-vault/"))) return fail("Invalid attachment");
    const {data:post} = await db.from("fs_threads").insert({
      id,channel,title:title.trim(),excerpt:excerpt.trim(),body_text,media_url:media_url||null,
      is_explicit:!!is_explicit,created_at:created,username
    }).select().single().throwOnError();
    return json({...post,replies:0});
  }
  if (!valid(data.thread,100)) return fail("Invalid thread");
  const {data:thread} = await db.from("fs_threads").select("id,channel,locked").eq("id",data.thread).maybeSingle().throwOnError();
  if (!thread) return fail("Thread not found",404);
  const society = await findSociety(thread.channel);
  if (!society) return fail("This discussion is archived.",409);
  if (action==="lock" && typeof data.locked==="boolean") {
    if (!username || !society.wardens.some(w=>w.username===username)) return fail("Warden access required.",403);
    await db.from("fs_threads").update({locked:data.locked}).eq("id",thread.id).throwOnError();
    return json(data.locked);
  }
  if (action==="reply" && valid(data.content,10000)) {
    if (thread.locked) return fail("Replies are locked.",409);
    const {data:reply,error} = await db.from("fs_replies").insert({
      id,thread_id:data.thread,content:data.content.trim(),created_at:created,username
    }).select().single();
    if (error?.code==="PT409") return fail("Replies are locked.",409);
    if (error) throw error;
    return json(reply);
  }
  if (action==="vote" && (data.type==="signal" || data.type==="noise")) {
    await db.rpc("fs_vote",{post_id:data.thread,kind:data.type}).throwOnError();
    return json(true);
  }
  return fail("Invalid request");
}
