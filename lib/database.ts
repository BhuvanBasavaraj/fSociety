import "server-only";
import {createClient} from "@supabase/supabase-js";
import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import type {Post,Reply,Society} from "./board";

function createDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !url.startsWith("https://")) throw new Error("Supabase not configured");
  return createClient(url,key,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}
  });
}

let client:ReturnType<typeof createDatabase> | undefined;
export function database() {
  return client ??= createDatabase();
}

type DB = ReturnType<typeof database>;

export async function joinedSocieties(db:DB, username:string) {
  const rows = await pages<{society:string}>((from,to)=>db.from("fs_society_memberships")
    .select("society").eq("username",username).order("society").range(from,to));
  return rows.map(row=>row.society);
}

export async function isAdmin(db:DB, username:string|null) {
  if (!username) return false;
  const {data} = await db.from("fs_admins").select("username").eq("username",username).maybeSingle().throwOnError();
  return Boolean(data);
}

export async function directory() {
  return pages<Society>((from,to)=>database().from("fs_societies")
    .select("slug,founder,wardens:fs_wardens(username)").order("slug").range(from,to));
}

export async function findSociety(slug:string) {
  const {data} = await database().from("fs_societies")
    .select("slug,founder,wardens:fs_wardens(username)").eq("slug",slug).maybeSingle().throwOnError();
  return data as Society | null;
}
const digest = (token:string) => createHash("sha256").update(token).digest("hex");
export const lifetime = 30*86400;

export async function viewer(db:DB,token:string) {
  if (!token) return null;
  const {data} = await db.from("fs_sessions").select("username").eq("digest",digest(token))
    .gt("expires_at",new Date().toISOString()).maybeSingle().throwOnError();
  return data?.username ?? null;
}

export async function revoke(db:DB,token:string) {
  await db.from("fs_sessions").delete()
    .or("digest.eq."+digest(token)+",expires_at.lte."+new Date().toISOString()).throwOnError();
}

export async function authenticate(db:DB,register:boolean,name:string,password:string,previous:string) {
  const {data:user} = await db.from("fs_users").select("salt,password_hash")
    .eq("name",name).maybeSingle().throwOnError();
  const salt = user?.salt ?? randomBytes(16).toString("hex");
  const key = await new Promise<Buffer>((resolve,reject)=>{
    scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024},
      (err,result)=>err ? reject(err) : resolve(result));
  });
  if (register) {
    const {error} = await db.from("fs_users").insert({name,salt,password_hash:key.toString("hex")});
    if (error?.code==="23505") return null;
    if (error) throw error;
  } else if (!user || !timingSafeEqual(Buffer.from(user.password_hash,"hex"),key)) return null;
  const token = randomBytes(32).toString("hex");
  await revoke(db,previous);
  await db.from("fs_sessions").insert({
    digest:digest(token),username:name,expires_at:new Date(Date.now()+lifetime*1000).toISOString()
  }).throwOnError();
  return token;
}

// Continue beyond the PostgREST row cap, including projects with a custom cap.
export async function pages<T>(read:(from:number,to:number)=>PromiseLike<{data:unknown,error:unknown}>) {
  const rows:T[] = [];
  for (;;) {
    const {data,error} = await read(rows.length,rows.length+499);
    if (error) throw error;
    if (!Array.isArray(data) || !data.length) return rows;
    rows.push(...data);
  }
}

type Comment = Reply & Pick<Post,"channel"|"title"> & {owner:string|null;thread_id:string};
export async function historyFor(name:string) {
  const db = database();
  const {data} = await db.from("fs_users").select("name").eq("name",name).maybeSingle().throwOnError();
  if (!data) return null;
  const threads = await pages<Pick<Post,"id"|"title"|"channel"|"created_at">>((a,b)=>
    db.from("fs_threads").select("id,title,channel,created_at").eq("username",name).eq("removed",false).is("deleted_at",null)
      .order("created_at",{ascending:false}).order("id").range(a,b));
  const read = (mine:boolean)=>pages<Reply & {thread_id:string;post:Pick<Post,"channel"|"title"|"username"|"deleted_at">}>((a,b)=>{
    const query = db.from("fs_replies").select("*,post:fs_threads!inner(title,channel,username,deleted_at)")
      .eq("removed",false).is("deleted_at",null).eq("post.removed",false)
      .order("created_at",{ascending:false}).order("id").range(a,b);
    return mine ? query.eq("username",name) : query.eq("post.username",name).is("post.deleted_at",null);
  });
  const [own,received] = await Promise.all([read(true),read(false)]);
  const comments:Comment[] = [...own,...received.filter(c=>c.username!==name)].map(({post,...c})=>({
    ...c,title:post.title,channel:post.channel,owner:post.deleted_at ? null : post.username
  }));
  return {threads,comments};
}
