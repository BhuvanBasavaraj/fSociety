"use client";

import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Minus, Plus } from "lucide-react";
import { api, type CommentVote, type Reply } from "@/lib/board";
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
  onVote:(replyId:string,update:VoteUpdate)=>void;
  onChanged:(replyId:string,update:CommentUpdate)=>void;
};

type VoteUpdate = {vote_score:number;viewer_vote:CommentVote};
type CommentUpdate = Pick<Reply,"content"|"edited_at"|"deleted_at">;
type CommentSort = "top" | "newest" | "oldest";

function CommentVotes({reply,threadId,username,onVote}:Pick<EditorProps,"threadId"|"username"> &
  Pick<TreeProps,"onVote"> & {reply:Reply}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const vote = reply.viewer_vote ?? 0;
  const link = "/login?back="+encodeURIComponent("/thread/"+threadId);
  const buttonStyle = "inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 hover:border-[#E4FF00] hover:text-[#E4FF00] disabled:opacity-60";

  async function cast(direction:CommentVote) {
    if (!username || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await api<VoteUpdate>("",{
        action:"comment-vote",thread:threadId,reply:reply.id,username,value:vote===direction?0:direction,
      });
      onVote(reply.id,next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your vote.");
    } finally {
      setBusy(false);
    }
  }

  function control(direction:1|-1) {
    const name = direction===1?"Upvote":"Downvote";
    const Icon = direction===1?ArrowUp:ArrowDown;
    return username===null
      ? <Link href={link} aria-label={"Log in to "+name.toLowerCase()} className={buttonStyle}><Icon size={16} aria-hidden/></Link>
      : <button type="button" aria-label={name} aria-pressed={vote===direction}
          disabled={busy || !username} onClick={()=>cast(direction)}
          className={buttonStyle + (vote===direction?" border-[#E4FF00] bg-[#E4FF00]/10 text-[#E4FF00]":"")}>
          <Icon size={16} aria-hidden/>
        </button>;
  }

  return <div>
    <div role="group" aria-label="Comment votes" className="inline-flex items-center gap-2 text-zinc-400">
      {control(1)}
      <output aria-label="Vote score" className="min-w-6 text-center font-mono text-sm tabular-nums text-zinc-100">{reply.vote_score}</output>
      {control(-1)}
    </div>
    {error && <p role="alert" className="mt-1 text-xs text-red-300">{error}</p>}
  </div>;
}

function OwnCommentActions({reply,threadId,username,onChanged}:{
  reply:Reply;threadId:string;username:string;onChanged:TreeProps["onChanged"];
}) {
  const inputId = useId();
  const [mode,setMode] = useState<"edit"|"delete"|null>(null);
  const [draft,setDraft] = useState(reply.content);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !mode || (mode==="edit" && !draft.trim())) return;
    setBusy(true);
    setError("");
    try {
      const changed = await api<CommentUpdate>("",{
        action:mode==="edit"?"edit-comment":"delete-comment",thread:threadId,reply:reply.id,username,content:draft,
      });
      onChanged(reply.id,changed);
      setMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your comment.");
    } finally {
      setBusy(false);
    }
  }

  if (!mode) return <div className="flex gap-3 text-xs text-zinc-400">
    <button type="button" onClick={()=>{setDraft(reply.content);setError("");setMode("edit");}}
      className="h-8 hover:text-[#E4FF00] hover:underline">Edit</button>
    <button type="button" onClick={()=>{setError("");setMode("delete");}}
      className="h-8 hover:text-red-300 hover:underline">Delete</button>
  </div>;

  return <form onSubmit={submit} className="mt-2 grid w-full gap-3 border border-white/15 bg-black p-3">
    {mode==="edit" ? <>
      <label htmlFor={inputId} className="text-sm">Edit comment</label>
      <textarea autoFocus id={inputId} rows={3} maxLength={10000} value={draft} onChange={e=>setDraft(e.target.value)}
        className="w-full resize-y border border-white/20 bg-black p-2 text-sm focus:outline-[#E4FF00]"/>
    </> : <p className="text-sm text-zinc-300">Delete this comment? Its text will be deleted permanently. Other users’ replies will stay visible.</p>}
    <div className="flex justify-end gap-3">
      <button type="button" disabled={busy} onClick={()=>setMode(null)} className="px-2 py-1 text-xs text-zinc-400 hover:text-white">Cancel</button>
      <button disabled={busy || (mode==="edit" && !draft.trim())}
        className={`px-3 py-2 text-xs font-semibold disabled:opacity-50 ${mode==="edit"?"bg-[#E4FF00] text-black":"border border-red-400/50 text-red-200"}`}>
        {mode==="edit"?"Save changes":"Delete comment"}
      </button>
    </div>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </form>;
}

export function ThreadReplies({replies,threadId,username,canReply,canModerate,onPosted,moderation,onVote,onChanged}:TreeProps) {
  const [replyingTo,setReplyingTo] = useState<string|null>(null);
  const [sort,setSort] = useState<CommentSort>("top");
  const [collapsed,setCollapsed] = useState<Set<string>>(()=>new Set());
  const byParent = useMemo(()=>{
    const groups = new Map<string|null,Reply[]>();
    const byId = new Map(replies.map(reply=>[reply.id,reply]));
    const kept = new Set(replies.filter(reply=>!reply.deleted_at).map(reply=>reply.id));
    for (const reply of replies) {
      if (reply.deleted_at) continue;
      let parent = reply.parent_id;
      while (parent && !kept.has(parent)) {
        kept.add(parent);
        parent = byId.get(parent)?.parent_id ?? null;
      }
    }
    for (const reply of replies) {
      if (!kept.has(reply.id)) continue;
      const parent = reply.parent_id && byId.has(reply.parent_id) ? reply.parent_id : null;
      const children = groups.get(parent) ?? [];
      children.push(reply);
      groups.set(parent,children);
    }
    // The API supplies chronological order even for removed placeholders with no public timestamp.
    for (const siblings of groups.values()) {
      if (sort==="oldest") continue;
      siblings.reverse();
      if (sort==="top") {
        siblings.sort((first,second)=>(second.removed || second.deleted_at ? 0 : second.vote_score)-
          (first.removed || first.deleted_at ? 0 : first.vote_score));
      }
    }
    return groups;
  },[replies,sort]);

  function toggleBranch(id:string) {
    setCollapsed(previous=>{
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function renderBranch(parent:string|null,depth:number):ReactNode {
    const children = byParent.get(parent);
    if (!children?.length) return null;
    return <ul id={parent===null?undefined:"branch-"+parent} hidden={parent!==null && collapsed.has(parent)}
      className={depth===0?"space-y-5":depth<=4?"mt-4 space-y-4 border-l border-white/15 pl-3 sm:pl-5":"mt-4 space-y-4"}>
      {children.map(reply=><li key={reply.id} id={"reply-"+reply.id} className="scroll-mt-5 min-w-0">
        <article className="min-w-0">
          {!reply.deleted_at && (!reply.removed || canModerate) && <div className="mb-2 flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-400">
            <Byline author={reply}/>
            <time dateTime={reply.created_at}>{new Date(reply.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>
            {reply.edited_at && <time dateTime={reply.edited_at} title={new Date(reply.edited_at).toLocaleString()}>Edited</time>}
          </div>}
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-300">
            {reply.deleted_at ? <em className="text-zinc-400">Comment deleted</em> :
              reply.removed && !canModerate ? <em className="text-zinc-400">Comment removed</em> : <ThreadText text={reply.content}/>}
          </p>
          {!reply.removed && !reply.deleted_at && <div className="mt-2 flex flex-wrap items-start gap-4">
            <CommentVotes key={username ?? ""} reply={reply} threadId={threadId} username={username} onVote={onVote}/>
            {canReply && <button type="button" aria-expanded={replyingTo===reply.id}
              className="h-8 text-xs font-semibold text-[#E4FF00] hover:underline"
              onClick={()=>setReplyingTo(current=>current===reply.id?null:reply.id)}>Reply</button>}
            {username && reply.username===username && <OwnCommentActions key={"owner:"+username} reply={reply} threadId={threadId}
              username={username} onChanged={onChanged}/>}
          </div>}
          {canModerate && !reply.deleted_at && moderation(reply)}
          {canReply && !reply.removed && !reply.deleted_at && replyingTo===reply.id && <ReplyEditor key={reply.id}
            parent={reply} username={username} threadId={threadId} onCancel={()=>setReplyingTo(null)}
            onPosted={posted=>{onPosted(posted);setReplyingTo(current=>current===reply.id?null:current);}}/>}
          {!!byParent.get(reply.id)?.length && <button type="button"
            aria-expanded={!collapsed.has(reply.id)} aria-controls={"branch-"+reply.id}
            onClick={()=>toggleBranch(reply.id)}
            className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded px-2 text-xs text-zinc-400 hover:bg-white/5 hover:text-[#E4FF00] focus-visible:outline-[#E4FF00]">
            {collapsed.has(reply.id) ? <Plus size={14} aria-hidden/> : <Minus size={14} aria-hidden/>}
            {collapsed.has(reply.id)?"Expand replies":"Collapse replies"}
          </button>}
        </article>
        {renderBranch(reply.id,depth+1)}
      </li>)}
    </ul>;
  }

  return <section className="mb-12">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
      <h2 className="font-mono text-xs uppercase tracking-widest text-zinc-400">
        {replies.filter(reply=>!reply.removed && !reply.deleted_at).length} comments
      </h2>
      <label className="flex items-center gap-2 text-xs text-zinc-400">
        Sort comments
        <select value={sort} onChange={event=>setSort(event.target.value as CommentSort)}
          className="rounded border border-white/15 bg-zinc-950 px-2 py-1.5 text-zinc-100 focus-visible:outline-[#E4FF00]">
          <option value="top">Top voted</option>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
        </select>
      </label>
    </header>
    {renderBranch(null,0)}
  </section>;
}
