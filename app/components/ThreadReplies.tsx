"use client";

import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { api, type Reply } from "@/lib/board";
import { Byline } from "./Byline";
import { ThreadText } from "./ThreadMedia";

type EditorProps = {
  threadId:string;
  username:string|null|undefined;
  parent?:Reply;
  onPosted:(reply:Reply)=>void;
  onCancel?:()=>void;
};

export function ReplyEditor({threadId,username,parent,onPosted,onCancel}:EditorProps) {
  const id = useId();
  const [content,setContent] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || username===undefined || !content.trim()) return;
    setBusy(true);
    setError("");
    try {
      const reply = await api<Reply>("",{
        action:"reply",thread:threadId,username,content,parent_id:parent?.id ?? null,
      });
      onPosted(reply);
      setContent("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post reply.");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-3 grid gap-3 border border-white/10 bg-black p-4">
    <label htmlFor={id} className="text-sm text-zinc-300">
      {parent ? (parent.username ? "Reply to @"+parent.username : "Reply to comment") : "Add a comment"}
    </label>
    <textarea id={id} rows={3} maxLength={10000} value={content}
      onChange={event=>setContent(event.target.value)}
      className="w-full resize-y border border-white/10 bg-white/[0.03] p-3 text-sm text-white focus:border-[#E4FF00] focus:outline-none"
      placeholder="Write a reply…"/>
    <div className="flex flex-wrap items-center justify-end gap-3">
      <span className="mr-auto text-xs text-zinc-400">Posting as {username ? "@"+username : "Anonymous"}</span>
      {onCancel && <button type="button" disabled={busy} onClick={onCancel} className="px-2 py-1 text-xs text-zinc-400 hover:text-white">Cancel</button>}
      <button disabled={busy || username===undefined || !content.trim()}
        className="bg-[#E4FF00] px-4 py-2 font-mono text-xs font-bold text-black disabled:opacity-50">
        {busy?"Posting…":parent?"Post reply":"Post comment"}
      </button>
    </div>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </form>;
}

type TreeProps = Pick<EditorProps,"threadId"|"username"|"onPosted"> & {
  replies:Reply[];
  canReply:boolean;
  canModerate?:boolean;
  moderation:(reply:Reply)=>ReactNode;
};

export function ThreadReplies({replies,threadId,username,canReply,canModerate,onPosted,moderation}:TreeProps) {
  const [replyingTo,setReplyingTo] = useState<string|null>(null);
  const byParent = useMemo(()=>{
    const groups = new Map<string|null,Reply[]>();
    const ids = new Set(replies.map(reply=>reply.id));
    for (const reply of replies) {
      const parent = reply.parent_id && ids.has(reply.parent_id) ? reply.parent_id : null;
      const children = groups.get(parent) ?? [];
      children.push(reply);
      groups.set(parent,children);
    }
    return groups;
  },[replies]);

  function renderBranch(parent:string|null,depth:number):ReactNode {
    const children = byParent.get(parent);
    if (!children?.length) return null;
    return <ul className={depth===0?"space-y-5":depth<=4?"mt-4 space-y-4 border-l border-white/15 pl-3 sm:pl-5":"mt-4 space-y-4"}>
      {children.map(reply=><li key={reply.id} id={"reply-"+reply.id} className="scroll-mt-5 min-w-0">
        <article className="min-w-0">
          {(!reply.removed || canModerate) && <div className="mb-2 flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-400">
            <Byline author={reply}/>
            <time dateTime={reply.created_at}>{new Date(reply.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>
          </div>}
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">
            {reply.removed && !canModerate ? <em className="text-zinc-400">Comment removed</em> : <ThreadText text={reply.content}/>}
          </p>
          {canReply && !reply.removed && <button type="button" aria-expanded={replyingTo===reply.id}
            className="mt-2 text-xs font-semibold text-[#E4FF00] hover:underline"
            onClick={()=>setReplyingTo(current=>current===reply.id?null:reply.id)}>Reply</button>}
          {canModerate && moderation(reply)}
          {canReply && !reply.removed && replyingTo===reply.id && <ReplyEditor key={reply.id}
            parent={reply} username={username} threadId={threadId} onCancel={()=>setReplyingTo(null)}
            onPosted={posted=>{onPosted(posted);setReplyingTo(current=>current===reply.id?null:current);}}/>}
        </article>
        {renderBranch(reply.id,depth+1)}
      </li>)}
    </ul>;
  }

  return <section className="mb-12">
    <h2 className="mb-4 border-b border-white/10 pb-2 font-mono text-xs uppercase tracking-widest text-zinc-400">
      {replies.filter(reply=>!reply.removed).length} comments
    </h2>
    {renderBranch(null,0)}
  </section>;
}
