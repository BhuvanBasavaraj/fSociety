"use client";

import { Byline } from "./Byline";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/board";

export function useAccount() {
  const [name,setName] = useState<string|null>();
  useEffect(()=>{
    let active = true;
    const refresh = () => api<string|null>("?session").then(value=>{
      if(active) setName(value);
    }).catch(()=>{if(active) setName(undefined)});
    refresh();
    window.addEventListener("focus",refresh);
    return ()=>{ active=false; window.removeEventListener("focus",refresh); };
  },[]);
  return {name,setName};
}

export default function Account({name,setName}:ReturnType<typeof useAccount>) {
  const modal = useRef<HTMLDialogElement>(null);
  const [register,setRegister] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  async function submit(form?:FormData) {
    setBusy(true);
    setError("");
    try {
      const result = await api<string|null>("",form ? {
        action:register?"register":"login",name:form.get("name"),password:form.get("password")
      } : {action:"logout"});
      setName(result);
      modal.current?.close();
    } catch(err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
    {name ? <>
      <Byline author={{username:name}}/>
      <button disabled={busy} onClick={()=>submit()} className="hover:text-white text-zinc-400">Log out</button>
      {error && <span role="alert">{error}</span>}
    </> : <>
      <button className="text-zinc-300 hover:underline" onClick={()=>{setRegister(false);setError("");modal.current?.showModal()}}>Log in</button>
      <button className="text-[#E4FF00] hover:underline" onClick={()=>{setRegister(true);setError("");modal.current?.showModal()}}>Create account</button>
      <dialog ref={modal} className="m-auto w-[min(92vw,400px)] border border-white/20 bg-zinc-950 p-7 text-white backdrop:bg-black/80" onClose={e=>e.currentTarget.querySelector("form")?.reset()}>
        <form key={String(register)} className="grid gap-5" onSubmit={e=>{e.preventDefault();submit(new FormData(e.currentTarget))}}>
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-xl font-semibold">{register?"Create account":"Log in"}</h2>
            <button type="button" aria-label="Close" className="text-xl" onClick={()=>modal.current?.close()}>×</button>
          </div>
          <label>Username
            <input className="mt-2 block w-full border border-zinc-700 p-3" name="name" required autoComplete="username" pattern="[A-Za-z0-9_]{3,24}" title="3–24 letters, numbers or underscores"/>
          </label>
          <label>Password
            <input className="mt-2 block w-full border border-zinc-700 p-3" name="password" required type="password" minLength={10} maxLength={128} autoComplete={register?"new-password":"current-password"}/>
          </label>
          {register && <p className="text-zinc-400 leading-5">Use at least 10 characters. Save your password. There’s no email or phone recovery. Your posts and comments will be public on your profile.</p>}
          {error && <p role="alert" className="text-red-400">{error}</p>}
          <button disabled={busy} className="bg-[#E4FF00] p-3 font-bold text-black">{busy?"Please wait…":register?"Create account":"Log in"}</button>
          <button type="button" onClick={()=>{setRegister(!register);setError("")}}>{register?"Already registered? Log in":"New here? Create account"}</button>
        </form>
      </dialog>
    </>}
  </div>
}
