import { createClient } from "@supabase/supabase-js";
import { openStore } from "../lib/store.mjs";

const source = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

async function read(table) {
  const rows = [];
  for (;;) {
    const {data,error} = await source.from(table).select("*").order("id").range(rows.length,rows.length+499);
    if (error) throw new Error(table+" could not be read. "+error.message);
    if (!data.length) return rows;
    rows.push(...data);
  }
}

const threads = await read("threads");
const replies = await read("replies");
const db = openStore();
db.exec("BEGIN IMMEDIATE");
try {
  const post = db.prepare(`INSERT OR IGNORE INTO threads
    (id,channel,title,excerpt,body_text,media_url,is_explicit,created_at,legacy_author,signal,noise)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  for (const t of threads) {
    post.run(String(t.id),t.channel,t.title,t.excerpt,t.body_text??"",t.media_url??null,
      Number(Boolean(t.is_explicit)),new Date(t.created_at).toISOString(),t.author??null,t.signal??0,t.noise??0);
  }
  const reply = db.prepare(`INSERT OR IGNORE INTO replies
    (id,thread_id,content,created_at,legacy_author) VALUES (?,?,?,?,?)`);
  for (const r of replies) {
    reply.run("legacy-"+r.id,String(r.thread_id),r.content,new Date(r.created_at).toISOString(),r.author??null);
  }
  db.exec("COMMIT");
  console.log("Processed", threads.length, "threads and", replies.length, "replies.");
} catch(error) {
  db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}
