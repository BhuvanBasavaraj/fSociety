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
  const [newReply, setNewReply] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const handlePostReply = async () => {
    if (!newReply.trim()) return;
    setIsSubmitting(true);

    try {
      const data = await api<Reply>("",{action:"reply",thread:threadId,username:account.name,content:newReply});
      setReplies((prev) => [...prev, data]);
      setNewReply("");
    } catch (err) {
      alert("Could not post reply: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-black font-mono text-xs text-[#E4FF00]">
        DECRYPTING THREAD DATA...
      </div>
    );
  }

  if (!thread) return <Link href="/board">Thread unavailable. Return to board</Link>;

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
          {thread.removed && <p className="mb-3 text-sm text-red-300">Removed from the society feed.</p>}
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-400"><ThreadText text={thread.excerpt}/></p>
          {thread.body_text && <p className="mt-4 whitespace-pre-wrap break-words"><ThreadText text={thread.body_text}/></p>}
          <ThreadMedia key={thread.id} attachments={[...(thread.media_urls ?? []), ...(thread.media_url ? [thread.media_url] : [])]}
            explicit={thread.is_explicit}/>
          <footer className="mt-8 flex items-center gap-4 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
            <span>BY: <Byline author={thread}/></span>
          </footer>
          {isWarden && <div aria-label="Moderate thread" className="mt-5 flex flex-wrap gap-4 text-sm text-[#E4FF00]">
            <button disabled={changingLock} onClick={()=>moderate("locked",!thread.locked)}>{thread.locked?"Unlock replies":"Lock replies"}</button>
            <button disabled={changingLock} onClick={()=>moderate("pinned",!thread.pinned)}>{thread.pinned?"Unpin thread":"Pin thread"}</button>
            <button disabled={changingLock} onClick={()=>moderate("removed",!thread.removed)}>{thread.removed?"Restore thread":"Remove thread"}</button>
            {banControl(thread.username)}
          </div>}
        </motion.article>

        {/* The Replies Feed */}
        <div className="mb-12 flex flex-col gap-4">
          <h3 className="text-[10px] font-mono tracking-widest uppercase text-zinc-600 border-b border-white/10 pb-2">
            {replies.length} REPLIES
          </h3>

          {replies.map((reply, i) => (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i,4) * 0.05 }} id={"reply-"+reply.id} key={reply.id} className="border-l-2 border-white/10 pl-6 py-2">
              <div className="mb-2 flex items-center gap-3 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
                <Byline author={reply}/>
                <span>•</span>
                <span>{new Date(reply.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-400"><ThreadText text={reply.content}/></p>
              {isWarden && <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#E4FF00]">
                {reply.removed && <span className="text-red-300">Removed</span>}
                <button disabled={changingLock} onClick={()=>moderate("removed",!reply.removed,{reply:reply.id})}>
                  {reply.removed?"Restore reply":"Remove reply"}
                </button>
                {banControl(reply.username)}
              </div>}
            </motion.div>
          ))}
        </div>

        {/* The Reply Input Terminal */}
        {!society || thread.locked || thread.removed || (account.name && bans.includes(account.name)) ? <p className="text-sm text-zinc-400">
          {!society ? "This discussion is archived." : thread.removed ? "This discussion has been removed." : thread.locked ? "A Warden has locked replies." : "Posting is suspended in this society."}
        </p> : <div className="border border-white/10 bg-black p-6 shadow-2xl">
          <p className="mb-3 text-xs text-zinc-400">Replying as {account.name ? "@"+account.name : "Anonymous"}</p>
          <textarea maxLength={10000}
            rows={3}
            value={newReply}
            onChange={(e) => setNewReply(e.target.value)}
            placeholder="Contribute to the investigation..."
            className="w-full resize-none bg-white/[0.03] border border-white/10 p-4 text-sm text-white focus:border-[#E4FF00] focus:outline-none focus:shadow-[0_0_10px_rgba(228,255,0,0.1)] transition-all mb-4 font-sans"
          />
          <div className="flex justify-end">
            <button onClick={handlePostReply} disabled={isSubmitting || account.name===undefined || !newReply.trim()} className="bg-[#E4FF00] px-6 py-2 text-[10px] font-bold tracking-widest text-black hover:bg-white hover:shadow-[0_0_15px_rgba(255,255,255,0.3)] transition-all disabled:opacity-50 font-mono">
              {isSubmitting ? "POSTING..." : "POST REPLY"}
            </button>
          </div>
        </div>}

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
