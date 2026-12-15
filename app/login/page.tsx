"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, KeyRound, UserRound } from "lucide-react";
import { api } from "@/lib/board";
import styles from "./login.module.css";

function Access() {
  const params = useSearchParams();
  const router = useRouter();
  const register = params.get("mode")==="register";
  const dest = params.get("back") || "";
  const back = dest === "/admin" || /^\/(s|thread)\/[a-zA-Z0-9_-]+$/.test(dest) ? dest : "/board";
  const [visible,setVisible] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      await api("",{action:register?"register":"login",name:values.get("name"),password:values.get("password")});
      router.replace(back);
      router.refresh();
    } catch(e) {
      setError(e instanceof Error ? e.message : "Could not connect. Try again.");
      setBusy(false);
    }
  }

  return <form className={styles.form} onSubmit={submit} key={String(register)}>
    <div className={styles.kicker}><i/> fSociety <span>/</span> {register?"02":"01"}</div>
    <h1>{register?"Create account":"Welcome back"}<em>_</em></h1>
    <p>{register ? "Choose a public username. No email or phone required." : "Log in with your username and password."}</p>
    <label htmlFor="name">Username</label>
    <div className={styles.field}>
      <UserRound size={17}/>
      <input id="name" name="name" placeholder="Your username" required autoComplete="username"
        autoCapitalize="none" spellCheck={false} pattern="[A-Za-z0-9_]{3,24}" title="3–24 letters, numbers or underscores"/>
    </div>
    <label htmlFor="password">Password</label>
    <div className={styles.field}>
      <KeyRound size={17}/>
      <input id="password" name="password" required minLength={10} maxLength={128}
        type={visible?"text":"password"} autoComplete={register?"new-password":"current-password"}
        placeholder={register?"At least 10 characters":"Your password"}/>
      <button type="button" onClick={()=>setVisible(!visible)} aria-label={visible?"Hide password":"Show password"}>
        {visible?<EyeOff size={18}/>:<Eye size={18}/>}
      </button>
    </div>
    {register && <p className={styles.note}>Save your password. There’s no account recovery. Your posts and comments will appear on your public profile.</p>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <button className={styles.submit} disabled={busy}>{busy?"Connecting…":register?"Create account":"Log in"}<ArrowRight size={19}/></button>
    <div className={styles.switcher}>{register?"Already a member?":"New to fSociety?"}{" "}
      <Link onClick={()=>{setError("");setVisible(false)}} href={"/login?"+(register?"":"mode=register&")+"back="+encodeURIComponent(back)}>
        {register?"Log in":"Create account"}
      </Link>
    </div>
    <Link className={styles.guest} href={back}>Continue as guest ↗</Link>
  </form>;
}

export default function LoginPage() {
  return <main className={styles.page}>
    <div className={styles.shell}>
      <div className={styles.poster} aria-hidden="true">
        <div className={styles.art}>
          <div className={styles.frame}>
            <div className={styles.mask}/>
            <div className={styles.scan}/>
          </div>
          <div className={styles.word}>fsociety</div>
        </div>
      </div>
      <Suspense fallback={<div className={styles.form}>Loading…</div>}><Access/></Suspense>
    </div>
  </main>;
}
