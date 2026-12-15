"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { api, type Society } from "@/lib/board";
import { wardenQuestions } from "@/lib/warden-questions";

type Receipt = {submitted_at:string;status:"pending"|"approved"|"rejected"};

export function WardenApplication({society,username}:{society:Society;username?:string|null}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [receipt,setReceipt] = useState<Receipt|null>(null);
  const [busy,setBusy] = useState(false);
  const [checking,setChecking] = useState(false);
  const [error,setError] = useState("");
  const questions = wardenQuestions(society.slug,society.founder===null);

  if (username && society.wardens.some(warden=>warden.username===username)) return null;

  async function open() {
    setError("");
    dialog.current?.showModal();
    if (!username) return;
    setChecking(true);
    try {
      setReceipt(await api<Receipt|null>("?warden="+encodeURIComponent(society.slug)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check for an existing application.");
    } finally {
      setChecking(false);
    }
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || checking) return;
    setBusy(true);
    setError("");
    const answers = Object.fromEntries(new FormData(event.currentTarget));
    try {
      setReceipt(await api<Receipt>("",{action:"apply-warden",society:society.slug,username,answers}));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your application.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button disabled={username===undefined} onClick={open} className="border border-[#E4FF00]/40 px-4 py-2 font-semibold text-[#E4FF00] hover:bg-[#E4FF00]/10 disabled:opacity-60">
      Apply to be a Warden
    </button>
    <dialog ref={dialog} aria-labelledby="warden-application-title" className="m-auto max-h-[90dvh] w-[min(94vw,680px)] overflow-y-auto border border-white/15 bg-zinc-950 p-5 text-white backdrop:bg-black/80 sm:p-8">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-[#E4FF00]">s/{society.slug}</p>
          <h2 id="warden-application-title" className="mt-2 text-xl font-bold">Warden application</h2>
        </div>
        <button type="button" aria-label="Close" onClick={()=>dialog.current?.close()}><X size={20}/></button>
      </header>
      {checking ? <p role="status">Checking application status…</p> : !username ?
        <Link className="text-[#E4FF00] underline" href={"/login?back="+encodeURIComponent("/s/"+society.slug)}>Log in to apply</Link>
      : receipt ? <p role="status">{{
        pending:"Your application was submitted for review.",
        approved:"Your application was approved.",
        rejected:"Your application was reviewed and declined.",
      }[receipt.status]}</p>
      : <form onSubmit={submit} className="grid gap-6">
        <p className="text-sm leading-relaxed text-zinc-400">Explain what you would do and why. Write 60–2,400 characters per answer. Avoid including real names, contact information, or other identifying details. An automated assessment helps inform human review.</p>
        {questions.map(question=><label key={question.id} className="grid gap-2 text-sm font-semibold">
          {question.title}
          <span className="font-normal leading-relaxed text-zinc-300">{question.prompt}</span>
          <textarea name={question.id} required minLength={60} maxLength={2400} rows={4}
            className="w-full resize-y border border-zinc-700 bg-black p-3 font-normal outline-[#E4FF00]"/>
        </label>)}
        {error && <p role="alert" className="text-red-400">{error}</p>}
        <button disabled={busy} className="bg-[#E4FF00] px-4 py-3 font-semibold text-black disabled:opacity-60">
          {busy?"Submitting…":"Submit application"}
        </button>
      </form>}
    </dialog>
  </>;
}
