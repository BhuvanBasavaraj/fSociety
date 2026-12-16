"use client";

import { useId, useState, type FormEvent } from "react";
import { api, type Post } from "@/lib/board";

type ThreadUpdate = Pick<Post,"title"|"excerpt"|"body_text"|"media_url"|"media_urls"|"edited_at"|"deleted_at"|"locked"|"pinned">;

export function OwnThreadActions({thread,username,onChanged}:{
  thread:Post;username:string;onChanged:(update:ThreadUpdate)=>void;
}) {
  const id = useId();
  const [mode,setMode] = useState<"edit"|"delete"|null>(null);
  const [draft,setDraft] = useState({title:thread.title,excerpt:thread.excerpt,body_text:thread.body_text ?? ""});
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  function open(next:"edit"|"delete") {
    setDraft({title:thread.title,excerpt:thread.excerpt,body_text:thread.body_text ?? ""});
    setError("");
    setMode(next);
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !mode || (mode==="edit" && (!draft.title.trim() || !draft.excerpt.trim()))) return;
    setBusy(true);
    setError("");
    try {
      const update = await api<ThreadUpdate>("",{
        action:mode==="edit"?"edit-thread":"delete-thread", thread:thread.id, username,
        ...(mode==="edit" ? draft : {}),
      });
      onChanged(update);
      setMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your thread.");
    } finally {
      setBusy(false);
    }
  }

  if (!mode) return <div className="mt-4 flex gap-4 text-sm text-zinc-400">
    {!thread.removed && <button type="button" onClick={()=>open("edit")} className="hover:text-[#E4FF00] hover:underline">Edit thread</button>}
    <button type="button" onClick={()=>open("delete")} className="hover:text-red-300 hover:underline">Delete thread</button>
  </div>;

  const inputStyle = "mt-1 block w-full border border-white/20 bg-black p-2 text-sm focus:outline-[#E4FF00]";
  return <form aria-label={mode==="edit"?"Edit thread":"Confirm thread deletion"} onSubmit={submit}
    className="mt-5 grid gap-4 border border-white/15 bg-black p-4">
    {mode==="edit" ? <>
      <label htmlFor={id+"-title"} className="text-sm">Title
        <input autoFocus id={id+"-title"} required maxLength={180} value={draft.title} className={inputStyle}
          onChange={e=>setDraft({...draft,title:e.target.value})}/>
      </label>
      <label htmlFor={id+"-summary"} className="text-sm">Summary
        <textarea id={id+"-summary"} required rows={2} maxLength={2000} value={draft.excerpt} className={inputStyle}
          onChange={e=>setDraft({...draft,excerpt:e.target.value})}/>
      </label>
      <label htmlFor={id+"-text"} className="text-sm">Thread text
        <textarea id={id+"-text"} rows={5} maxLength={50000} value={draft.body_text} className={inputStyle}
          onChange={e=>setDraft({...draft,body_text:e.target.value})}/>
      </label>
    </> : <p className="text-sm text-zinc-300">
      Delete this thread? Its title, text, and attachments will be removed from the page. Existing comments will stay visible and new comments will close.
    </p>}
    <div className="flex justify-end gap-3">
      <button type="button" disabled={busy} onClick={()=>setMode(null)} className="px-2 py-1 text-xs text-zinc-400 hover:text-white">Cancel</button>
      <button disabled={busy || (mode==="edit" && (!draft.title.trim() || !draft.excerpt.trim()))}
        className={`px-3 py-2 text-xs font-semibold disabled:opacity-50 ${mode==="edit"?"bg-[#E4FF00] text-black":"border border-red-400/50 text-red-200"}`}>
        {mode==="edit"?"Save changes":"Confirm deletion"}
      </button>
    </div>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </form>;
}
