"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import { motion } from "framer-motion";
import { supabase, writeAsGuest } from "@/lib/supabase";

const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-mono" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

type Thread = {
  id: string;
  channel: string;
  title: string;
  excerpt: string;
  author: string;
  created_at: string;
};

type Reply = {
  id: string;
  author: string;
  content: string;
  created_at: string;
};

function ThreadContent() {
  const params = useParams();
  const threadId = params.id as string;
  const router = useRouter();

  const [thread, setThread] = useState<Thread | null>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [newReply, setNewReply] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      // 1. Fetch the main thread
      const { data: threadData, error: threadError } = await supabase
        .from('threads')
        .select('*')
        .eq('id', threadId)
        .single();

      if (threadError || !threadData) {
        alert("ERROR: Thread not found or corrupted.");
        router.push('/board');
        return;
      }
      setThread(threadData);

      // 2. Fetch the discussion replies
      const { data: repliesData } = await supabase
        .from('replies')
        .select('*')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true });

      if (repliesData) {
        setReplies(repliesData);
      }

      setIsLoading(false);
    };

    fetchData();
  }, [threadId, router]);

  const handlePostReply = async () => {
    if (!newReply.trim()) return;
    setIsSubmitting(true);

    try {
      // Insert into PostgreSQL
      const { data, error } = await writeAsGuest(() => supabase
        .from('replies')
        .insert([{ thread_id: threadId, author: 'Anonymous', content: newReply }])
        .select()
        .single());

      if (error) throw error;

      // Update local state to show instantly
      setReplies((prev) => [...prev, data]);
      setNewReply("");
    } catch (err) {
      alert("Decryption Failed: " + (err instanceof Error ? err.message : String(err)));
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

  if (!thread) return null;

  return (
    <div className={`${mono.variable} ${sans.variable} min-h-screen bg-black text-zinc-300 font-sans selection:bg-[#E4FF00] selection:text-black`}>
      <div className="mx-auto max-w-3xl px-6 py-12">

        {/* Top Navigation */}
        <Link href="/board" className="inline-flex items-center gap-2 text-[10px] font-mono tracking-widest text-zinc-500 hover:text-[#E4FF00] transition-colors mb-10">
          ← RETURN TO BOARD
        </Link>

        {/* The Original Post */}
        <motion.article initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-12 border border-white/10 bg-white/[0.02] p-8">
          <header className="mb-6 flex items-center justify-between border-b border-white/10 pb-4 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
            <span>/s/{thread.channel}</span>
            <span>THREAD #{thread.id}</span>
          </header>
          <h1 className="mb-6 text-2xl font-bold tracking-tight text-white">{thread.title}</h1>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-400">{thread.excerpt}</p>
          <footer className="mt-8 flex items-center gap-4 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
            <span>BY: <span className="font-bold text-[#E4FF00]">{thread.author}</span></span>
          </footer>
        </motion.article>

        {/* The Replies Feed */}
        <div className="mb-12 flex flex-col gap-4">
          <h3 className="text-[10px] font-mono tracking-widest uppercase text-zinc-600 border-b border-white/10 pb-2">
            {replies.length} REPLIES
          </h3>

          {replies.map((reply, i) => (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }} key={reply.id} className="border-l-2 border-white/10 pl-6 py-2">
              <div className="mb-2 flex items-center gap-3 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
                <span className="font-bold text-zinc-300">{reply.author}</span>
                <span>•</span>
                <span>{new Date(reply.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <p className="text-sm leading-relaxed text-zinc-400">{reply.content}</p>
            </motion.div>
          ))}
        </div>

        {/* The Reply Input Terminal */}
        <div className="border border-white/10 bg-black p-6 shadow-2xl">
          <textarea
            rows={3}
            value={newReply}
            onChange={(e) => setNewReply(e.target.value)}
            placeholder="Contribute to the investigation..."
            className="w-full resize-none bg-white/[0.03] border border-white/10 p-4 text-sm text-white focus:border-[#E4FF00] focus:outline-none focus:shadow-[0_0_10px_rgba(228,255,0,0.1)] transition-all mb-4 font-sans"
          />
          <div className="flex justify-end">
            <button onClick={handlePostReply} disabled={isSubmitting} className="bg-[#E4FF00] px-6 py-2 text-[10px] font-bold tracking-widest text-black hover:bg-white hover:shadow-[0_0_15px_rgba(255,255,255,0.3)] transition-all disabled:opacity-50 font-mono">
              {isSubmitting ? "ENCRYPTING..." : "TRANSMIT REPLY"}
            </button>
          </div>
        </div>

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