"use client";

import { useState } from "react";
import { storageAttachment, webUrl } from "@/lib/thread-media";

export function ThreadText({ text }: { text:string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"']+)/gi);
  return <>{parts.map((part,index)=>{
    if (index%2===0) return part;
    let address = part.replace(/[.,!?;:]+$/,"");
    for (const [open,close] of [["(",")"],["[","]"]]) {
      while (address.endsWith(close) && address.split(close).length>address.split(open).length)
        address = address.slice(0,-1);
    }
    const url = webUrl(address);
    if (!url) return part;
    return <span key={index}><a href={url.href} target="_blank" rel="noopener noreferrer ugc"
      className="break-all text-[#E4FF00] underline underline-offset-2">{address}</a>{part.slice(address.length)}</span>;
  })}</>;
}

export function ThreadMedia({ attachments, explicit }: { attachments:string[]; explicit:boolean }) {
  const [revealed,setRevealed] = useState(false);
  const links = [...new Set(attachments)].filter(address=>webUrl(address));
  if (!links.length) return null;

  return <section aria-label="Thread attachments" className="mt-5 space-y-4">
    {explicit && <button type="button" aria-expanded={revealed} onClick={()=>setRevealed(!revealed)}
      className="border border-white/20 px-3 py-2 text-sm text-[#E4FF00]">
      {revealed?"Hide explicit attachments":"Show explicit attachments"}
    </button>}
    {(!explicit || revealed) && links.map((url,index)=>{
      const isUploaded = storageAttachment(url);
      const video = isUploaded && /\.(mp4|webm)$/i.test(url);
      return <figure key={url} className="space-y-2">
        {video ? <video src={url} controls playsInline preload="metadata"
          aria-label={"Video attachment "+(index+1)} className="max-h-[65vh] w-full bg-black"/>
        : isUploaded ? (
          // eslint-disable-next-line @next/next/no-img-element -- User uploads are served directly by Supabase.
          <img src={url} alt={"Image attachment "+(index+1)} loading="lazy"
            className="max-h-[65vh] w-full object-contain"/>
        ) : null}
        <figcaption><a href={url} target="_blank" rel="noopener noreferrer ugc" className="text-sm text-[#E4FF00] underline">
          Open attachment {index+1}
        </a></figcaption>
      </figure>;
    })}
  </section>;
}
