"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Byline } from "./Byline";
import { useEffect, useState } from "react";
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
  const back = encodeURIComponent(usePathname());
  const [error,setError] = useState(false);
  async function logout() {
    try {
      await api("",{action:"logout"});
      setName(null);
      setError(false);
    } catch { setError(true); }
  }
  return <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
    {name ? <>
      <Byline author={{username:name}}/>
      <button onClick={logout} className="hover:text-white text-zinc-400">Log out</button>
      {error && <span role="alert">Unable to log out. Retry.</span>}
    </> : <>
      <Link className="text-zinc-300 hover:underline" href={"/login?back="+back}>Log in</Link>
      <Link className="text-[#E4FF00] hover:underline" href={"/login?mode=register&back="+back}>Create account</Link>
    </>}
  </div>
}
