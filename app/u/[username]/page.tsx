import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { historyFor } from "@/lib/database";
import { Byline } from "@/app/components/Byline";
import type { Reply, Post } from "@/lib/board";

type Comment = Reply & Pick<Post,"channel"|"title"> & {owner:string|null;thread_id:string};
async function Profile({params}:PageProps<"/u/[username]">) {
  await connection();
  const name = (await params).username.toLowerCase();
  const history = await historyFor(name).catch(()=>undefined);
  if (history===undefined) return <p>Profiles are temporarily unavailable.</p>;
  if (!history) notFound();
  const threads = history.threads;
  const comments:Comment[] = history.comments;
  const mine = comments.filter(c=>c.username===name);
  const onThreads = comments.filter(c=>c.owner===name && c.username!==name);

  function discussion(label:string, rows:Comment[]) {
    return <section className="mt-10">
      <h2 className="mb-4 text-lg font-semibold">{label} · {rows.length}</h2>
      {rows.map(c=><article key={c.id} className="border-t border-white/15 py-4">
        <div className="text-xs text-zinc-400"><Byline author={c}/> · {c.created_at.slice(0,10)}</div>
        <p className="my-2 whitespace-pre-wrap break-words text-zinc-200">{c.content}</p>
        <Link href={"/thread/"+c.thread_id+"#reply-"+c.id} className="text-sm text-zinc-400 hover:text-[#E4FF00]">s/{c.channel} · {c.title} ↗</Link>
      </article>)}
    </section>;
  }
  return <>
    <h1 className="mt-10 break-all text-3xl font-bold text-[#E4FF00]">@{name}</h1>
    <section className="mt-10">
      <h2 className="mb-4 text-lg font-semibold">Threads · {threads.length}</h2>
      {threads.map(t=><Link key={t.id} href={"/thread/"+t.id} className="block border-t border-white/15 py-4 hover:text-[#E4FF00]">
        <div className="mb-2 font-mono text-xs text-zinc-400">s/{t.channel} · {t.created_at.slice(0,10)}</div>
        {t.title}
      </Link>)}
    </section>
    {discussion("Comments",mine)}
    {discussion("Replies from others on these threads",onThreads)}
  </>;
}

export default function ProfilePage(props:PageProps<"/u/[username]">) {
  return <main className="mx-auto w-full max-w-3xl px-6 py-12">
    <Link href="/board" className="font-mono text-xs text-zinc-400 hover:text-white">← RETURN TO BOARD</Link>
    <Suspense fallback={<p>Loading profile…</p>}><Profile {...props}/></Suspense>
  </main>;
}
