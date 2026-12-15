"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/board";

type Decision = "approved" | "rejected";
export type Application = {
  id:string;
  society:string;
  applicant:string;
  status:"pending"|Decision;
  submitted_at:string;
  reviewed_at:string|null;
  reviewed_by:string|null;
  questions:{id:string;title:string;prompt:string}[];
  answers:Record<string,string>;
  evaluation:{version:string;criteria:{id:string;score:number|null}[]};
};

export function ReviewApplication({application,username}:{application:Application;username:string}) {
  const router = useRouter();
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState(application.status);
  const [error,setError] = useState("");
  async function review(decision:Decision) {
    setBusy(true);
    setError("");
    try {
      await api("",{action:"review-warden",id:application.id,decision,username});
      setStatus(decision);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record the decision.");
    } finally {
      setBusy(false);
    }
  }
  return <details className="mb-3 border border-white/15 bg-zinc-950 p-4">
    <summary className="cursor-pointer font-semibold">
      @{application.applicant} · s/{application.society} · <span className="capitalize text-zinc-400">{status}</span>
    </summary>
    <div className="mt-4 space-y-5">
      <p className="text-xs text-zinc-400">Submitted {application.submitted_at.slice(0,10)} · Model {application.evaluation.version}
        {application.reviewed_by && ` · Reviewed by @${application.reviewed_by} on ${application.reviewed_at?.slice(0,10)}`}
      </p>
      {application.questions.map(question=>{
        const score = application.evaluation.criteria.find(item=>item.id===question.id)?.score;
        return <section key={question.id} className="border-t border-white/10 pt-4">
          <h3 className="font-semibold">{question.title} · <span className="text-[#E4FF00]">{score==null?"Unscored":score+"/100"}</span></h3>
          <p className="mt-1 text-sm text-zinc-400">{question.prompt}</p>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm">{application.answers[question.id]}</p>
        </section>;
      })}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {status==="pending" && <div className="flex flex-wrap gap-3">
        <button disabled={busy} onClick={()=>review("approved")} className="bg-[#E4FF00] px-4 py-2 font-semibold text-black">Approve and appoint</button>
        <button disabled={busy} onClick={()=>review("rejected")} className="border border-red-400/50 px-4 py-2 text-red-300">Reject</button>
      </div>}
    </div>
  </details>;
}
