"use client";

import { useRef, useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, Shield, X } from "lucide-react";
import { api, societySlug, type Society } from "@/lib/board";
import { Byline } from "./Byline";

export function CreateSociety({username}:{username:string|null|undefined}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const path = usePathname();
  const [name,setName] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const slug = await api<string>("",{action:"society",name,username});
      dialog.current?.close();
      setName("");
      router.push("/s/"+slug);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the society.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button onClick={()=>{setError("");dialog.current?.showModal()}}
      className="flex items-center gap-2 border border-[#E4FF00]/40 px-3 py-2 text-xs font-semibold text-[#E4FF00] hover:bg-[#E4FF00]/10">
      <Plus size={15}/> Create society
    </button>
    <dialog ref={dialog} aria-labelledby="create-title" className="m-auto w-[min(92vw,420px)] border border-white/15 bg-zinc-950 p-6 text-white backdrop:bg-black/80">
      <header className="mb-5 flex items-center justify-between">
        <h2 id="create-title" className="text-xl font-bold">Create a society</h2>
        <button aria-label="Close" onClick={()=>dialog.current?.close()}><X size={19}/></button>
      </header>
      {username ? <form onSubmit={create} className="grid gap-4 text-sm">
        <label>Society name
          <input required minLength={3} maxLength={32} value={name} onChange={e=>setName(e.target.value)}
            className="mt-2 block w-full border border-zinc-700 bg-black p-3 outline-[#E4FF00]" placeholder="e.g. Indian cinema"/>
        </label>
        <p className="break-all font-mono text-[#E4FF00]">s/{societySlug(name)||"your-society"}</p>
        <p className="text-zinc-400">You’ll be the first Warden as @{username}. Wardens can lock and reopen replies.</p>
        {error && <p role="alert" className="text-red-400">{error}</p>}
        <button disabled={busy} className="bg-[#E4FF00] p-3 font-semibold text-black">{busy?"Creating…":"Create society"}</button>
      </form> : <>
        <p className="mb-5 text-sm text-zinc-400">Log in to create a society and become its first Warden.</p>
        <Link className="block bg-[#E4FF00] p-3 text-center font-semibold text-black" href={"/login?back="+encodeURIComponent(path)}>Log in</Link>
      </>}
    </dialog>
  </>;
}

export function Wardens({society}:{society:Society}) {
  return <section className="mb-6 flex flex-wrap items-center justify-between gap-4 border border-white/10 bg-zinc-950 p-5 text-sm">
    <div>
      <h2 className="mb-2 flex items-center gap-2 font-semibold text-white"><Shield size={16} className="text-[#E4FF00]"/> Wardens</h2>
      <div className="flex flex-wrap gap-3 text-xs text-zinc-400">
        {society.wardens.length ? society.wardens.map(w=><Byline key={w.username} author={w}/>) : "Warden positions open"}
      </div>
    </div>
    <div className="text-center">
      <button disabled className="cursor-not-allowed border border-zinc-700 px-4 py-2 font-semibold text-zinc-300">Apply to be a Warden</button>
      <p className="mt-1 text-xs text-zinc-400">Applications coming soon</p>
    </div>
  </section>;
}
