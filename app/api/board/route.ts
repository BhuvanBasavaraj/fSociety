import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { database, authenticate, lifetime, pages, revoke, viewer } from "@/lib/database";
import { societies } from "@/lib/board";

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
    const id = params.get("thread");
    if (id) {
      const {data:thread} = await db.from("fs_threads").select("*").eq("id",id).maybeSingle().throwOnError();
      if (!thread) return fail("Thread not found",404);
      const replies = await pages((a,b)=>db.from("fs_replies").select("*").eq("thread_id",id)
        .order("created_at").order("id").range(a,b));
      return json({thread,replies});
    }
    const channel = params.get("channel");
    const posts = await pages<{fs_replies:{count:number}[]}>((a,b)=>{
      const query = db.from("fs_threads")
        .select("id,channel,title,excerpt,is_explicit,created_at,username,legacy_author,signal,noise,fs_replies(count)")
        .order("created_at",{ascending:false}).order("id").range(a,b);
      return channel ? query.eq("channel",channel) : query;
    });
    return json(posts.map(({fs_replies,...post})=>({...post,replies:fs_replies[0]?.count ?? 0})));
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
  if (action !== "vote" && data.username !== username) return fail("Your session changed. Refresh before posting.",409);
  const created = new Date().toISOString();
  const id = randomBytes(8).toString("hex");
  const valid = (s:unknown,max:number) => typeof s==="string" && s.trim().length>0 && s.length<=max;
  if (action==="thread") {
    const {channel,title,excerpt,body_text,media_url,is_explicit} = data;
    if (!societies.includes(channel) || !valid(title,180) || !valid(excerpt,2000) ||
      typeof body_text!=="string" || body_text.length>50000) return fail("Check the society, title and text lengths.");
    if (media_url && (typeof media_url!=="string" || !media_url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL+"/storage/v1/object/public/evidence-vault/"))) return fail("Invalid attachment");
    const {data:post} = await db.from("fs_threads").insert({
      id,channel,title:title.trim(),excerpt:excerpt.trim(),body_text,media_url:media_url||null,
      is_explicit:!!is_explicit,created_at:created,username
    }).select().single().throwOnError();
    return json({...post,replies:0});
  }
  if (!valid(data.thread,100)) return fail("Invalid thread");
  const {data:thread} = await db.from("fs_threads").select("id").eq("id",data.thread).maybeSingle().throwOnError();
  if (!thread) return fail("Thread not found",404);
  if (action==="reply" && valid(data.content,10000)) {
    const {data:reply} = await db.from("fs_replies").insert({
      id,thread_id:data.thread,content:data.content.trim(),created_at:created,username
    }).select().single().throwOnError();
    return json(reply);
  }
  if (action==="vote" && (data.type==="signal" || data.type==="noise")) {
    await db.rpc("fs_vote",{post_id:data.thread,kind:data.type}).throwOnError();
    return json(true);
  }
  return fail("Invalid request");
}
