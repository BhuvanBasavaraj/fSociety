"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import { motion } from "framer-motion";
import { Byline } from "@/app/components/Byline";
import Account, { useAccount } from "@/app/components/Account";
import { api, type Post, type Reply, type Society } from "@/lib/board";
import { ThreadMedia, ThreadText } from "@/app/components/ThreadMedia";
import { ReplyEditor, ThreadReplies } from "@/app/components/ThreadReplies";
import { OwnThreadActions } from "@/app/components/OwnThreadActions";

const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-mono" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

function ThreadContent() {
  const params = useParams();
  const threadId = params.id as string;
  const account = useAccount();

  const [thread, setThread] = useState<Post | null>(null);
  const [society,setSociety] = useState<Society|null>(null);
  const [changingLock,setChangingLock] = useState(false);
  const [bans,setBans] = useState<string[]>([]);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api<{thread:Post;replies:Reply[];society:Society|null;bans:string[]}>("?thread="+encodeURIComponent(threadId))
      .then(data=>{
        if(active){setThread(data.thread);setReplies(data.replies);setSociety(data.society);setBans(data.bans)}
      }).catch(()=>{if(active)setThread(null)})
      .finally(()=>{if(active)setIsLoading(false)});
    return ()=>{active=false};
  }, [threadId, account.name]);

  useEffect(()=>{
    if(!isLoading && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },[isLoading]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-black font-mono text-xs text-[#E4FF00]">
        DECRYPTING THREAD DATA...
      </div>
    );
  }

  if (!thread) return <Link href="/board">Thread unavailable. Return to board</Link>;

  const postingClosed = !society || thread.locked || thread.removed || Boolean(thread.deleted_at) || Boolean(account.name && bans.includes(account.name));
  const isWarden = society?.wardens.some(w=>w.username===account.name);
  async function moderate(field:"locked"|"pinned"|"removed"|"banned",value:boolean, options:{reply?:string;target?:string} = {}) {
    setChangingLock(true);
    try {
      await api("",{action:"moderate",thread:threadId,field,value,username:account.name,...options});
      if (field==="banned" && options.target) {
        const target = options.target;
        setBans(current=>value ? [...new Set([...current,target])] : current.filter(name=>name!==target));
      } else if (options.reply) {
        setReplies(current=>current.map(reply=>reply.id===options.reply ? {...reply,removed:value} : reply));
      } else {
        setThread(current=>current && {...current,[field]:value});
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not update thread.");
    } finally {
      setChangingLock(false);
    }
  }

  function banControl(username:string|null) {
    if (!isWarden || !username || society?.wardens.some(w=>w.username===username)) return null;
    const banned = bans.includes(username);
    return <button disabled={changingLock} className="text-[#E4FF00] underline"
      onClick={()=>moderate("banned",!banned,{target:username})}>{banned?"Unban":"Ban"} @{username}</button>;
  }

  return (
    <div className={`${mono.variable} ${sans.variable} min-h-screen bg-black text-zinc-300 font-sans selection:bg-[#E4FF00] selection:text-black`}>
      <div className="mx-auto max-w-3xl px-6 py-12">

        <div className="mb-6 flex justify-end"><Account {...account}/></div>
        <Link href="/board" className="inline-flex items-center gap-2 text-[10px] font-mono tracking-widest text-zinc-500 hover:text-[#E4FF00] transition-colors mb-10">
          ← RETURN TO BOARD
        </Link>

        {/* The Original Post */}
        <motion.article initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-12 border border-white/10 bg-white/[0.02] p-8">
          <header className="mb-6 flex items-center justify-between border-b border-white/10 pb-4 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
            {society ? <Link className="normal-case hover:text-white" href={"/s/"+thread.channel}>s/{thread.channel}</Link> : <span>Archived</span>}
            <span>THREAD #{thread.id}</span>
          </header>
          <h1 className="mb-6 text-2xl font-bold tracking-tight text-white">{thread.title}</h1>
          {thread.deleted_at ? <p className="text-sm text-zinc-400">The author deleted this thread. The discussion is still available below.</p> : <>
            {thread.removed && <p className="mb-3 text-sm text-red-300">Removed from the society feed.</p>}
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-400"><ThreadText text={thread.excerpt}/></p>
            {thread.body_text && <p className="mt-4 whitespace-pre-wrap break-words"><ThreadText text={thread.body_text}/></p>}
            <ThreadMedia key={thread.id} post={thread}/>
            <footer className="mt-8 flex items-center gap-4 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
              <span>BY: <Byline author={thread}/></span>
              {thread.edited_at && <time dateTime={thread.edited_at} title={new Date(thread.edited_at).toLocaleString()}>Edited</time>}
            </footer>
            {account.name && account.name===thread.username && <OwnThreadActions key={thread.id} thread={thread}
              username={account.name} onChanged={update=>setThread(current=>current && {...current,...update})}/>}
          </>}
          {isWarden && !thread.deleted_at && <div aria-label="Moderate thread" className="mt-5 flex flex-wrap gap-4 text-sm text-[#E4FF00]">
            <button disabled={changingLock} onClick={()=>moderate("locked",!thread.locked)}>{thread.locked?"Unlock replies":"Lock replies"}</button>
            <button disabled={changingLock} onClick={()=>moderate("pinned",!thread.pinned)}>{thread.pinned?"Unpin thread":"Pin thread"}</button>
            <button disabled={changingLock} onClick={()=>moderate("removed",!thread.removed)}>{thread.removed?"Restore thread":"Remove thread"}</button>
            {banControl(thread.username)}
          </div>}
        </motion.article>

        <ThreadReplies threadId={threadId} username={account.name} replies={replies}
          canReply={!postingClosed && account.name!==undefined} canModerate={isWarden}
          onPosted={reply=>setReplies(current=>[...current,reply])}
          onVote={(id,vote)=>setReplies(current=>current.map(reply=>reply.id===id ? {...reply,...vote} : reply))}
          onChanged={(id,update)=>setReplies(current=>current.map(reply=>reply.id===id ? {...reply,...update} : reply))}
          moderation={reply=><div className="mt-2 flex flex-wrap gap-4 text-xs text-[#E4FF00]">
            {reply.removed && <span className="text-red-300">Removed</span>}
            <button disabled={changingLock} onClick={()=>moderate("removed",!reply.removed,{reply:reply.id})}>
              {reply.removed?"Restore reply":"Remove reply"}
            </button>
            {banControl(reply.username)}
          </div>}/>
        {postingClosed ? <p className="text-sm text-zinc-400">
          {thread.deleted_at ? "This discussion is closed to new comments." :
            !society ? "This discussion is archived." : thread.removed ? "This discussion has been removed." :
            thread.locked ? "A Warden has locked replies." : "Posting is suspended in this society."}
        </p> : <ReplyEditor threadId={threadId} username={account.name}
          onPosted={reply=>setReplies(current=>[...current,reply])}/>}
      </div>
    </div>
  );
}

export default function ThreadPage() {
  return (
    <React.Suspense fallback={<div className="flex h-screen w-full items-center justify-center bg-black font-mono text-xs text-[#E4FF00]">ESTABLISHING SECURE LINK...</div>}>
      <ThreadContent />
    </React.Suspense>
  );
}
