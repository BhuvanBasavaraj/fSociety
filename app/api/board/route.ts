import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { database } from "@/lib/database";
import { authenticate, lifetime, revoke, viewer } from "@/lib/store.mjs";
import { societies } from "@/lib/board";

const cookie = "fs_session";
const fail = (error:string, status=400) => NextResponse.json({error},{status});
const json = (data:unknown) => NextResponse.json(data,{headers:{"Cache-Control":"private, no-store"}});
const tokenFor = (req: NextRequest) => req.cookies.get(cookie)?.value ?? "";

export function GET(req:NextRequest) {
  const db = database();
  const params = req.nextUrl.searchParams;
  if (params.has("session")) return json(viewer(db,tokenFor(req)));
  const id = params.get("thread");
  if (id) {
    const thread = db.prepare("SELECT * FROM threads WHERE id=?").get(id);
    if (!thread) return fail("Thread not found",404);
    return json({thread,replies:db.prepare("SELECT * FROM replies WHERE thread_id=? ORDER BY created_at").all(id)});
  }
  const channel = params.get("channel");
  return json(db.prepare(`SELECT id,channel,title,excerpt,is_explicit,created_at,username,legacy_author,signal,noise,
    (SELECT count(*) FROM replies WHERE thread_id=threads.id) AS replies
    FROM threads WHERE ? IS NULL OR channel=? ORDER BY created_at DESC`).all(channel,channel));
}

let hashing = 0;
const attempts = new Map<string,number[]>();
export async function POST(req:NextRequest) {
  const origin = req.headers.get("origin");
  if ((origin && origin !== req.nextUrl.protocol+"//"+req.headers.get("host")) ||
      req.headers.get("content-type") !== "application/json") return fail("Invalid request",403);
  const data = await req.json().catch(()=>null);
  if (!data || typeof data.action !== "string") return fail("Invalid request");
  const db = database();
  const previous = tokenFor(req);
  const {action,password} = data;
  if (action === "logout") {
    revoke(db,previous);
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
  const username = viewer(db,previous);
  if (action !== "vote" && data.username !== username) return fail("Your session changed. Refresh before posting.",409);
  const created = new Date().toISOString();
  const id = randomBytes(8).toString("hex");
  const valid = (s:unknown,max:number) => typeof s==="string" && s.trim().length>0 && s.length<=max;
  if (action==="thread") {
    const {channel,title,excerpt,body_text,media_url,is_explicit} = data;
    if (!societies.includes(channel) || !valid(title,180) || !valid(excerpt,2000) ||
      typeof body_text!=="string" || body_text.length>50000) return fail("Check the society, title and text lengths.");
    if (media_url && (typeof media_url!=="string" || !media_url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL+"/storage/v1/object/public/evidence-vault/"))) return fail("Invalid attachment");
    db.prepare(`INSERT INTO threads(id,channel,title,excerpt,body_text,media_url,is_explicit,created_at,username)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(id,channel,title.trim(),excerpt.trim(),body_text,media_url || null,+!!is_explicit,created,username);
    return json(db.prepare("SELECT *,0 AS replies FROM threads WHERE id=?").get(id));
  }
  if (!valid(data.thread,100) || !db.prepare("SELECT 1 FROM threads WHERE id=?").get(data.thread)) return fail("Thread not found",404);
  if (action==="reply" && valid(data.content,10000)) {
    db.prepare("INSERT INTO replies(id,thread_id,content,created_at,username) VALUES (?,?,?,?,?)")
      .run(id,data.thread,data.content.trim(),created,username);
    return json(db.prepare("SELECT * FROM replies WHERE id=?").get(id));
  }
  if (action==="vote" && (data.type==="signal" || data.type==="noise")) {
    db.prepare(data.type==="signal" ? "UPDATE threads SET signal=signal+1 WHERE id=?" :
      "UPDATE threads SET noise=noise+1 WHERE id=?").run(data.thread);
    return json(true);
  }
  return fail("Invalid request");
}
