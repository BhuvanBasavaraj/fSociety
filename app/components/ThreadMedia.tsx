"use client";

import { useState } from "react";
import type { Post } from "@/lib/board";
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

export function ThreadMedia({ post, preview = false }: {
  post: Pick<Post, "media_url" | "media_urls" | "is_explicit">;
  preview?: boolean;
}) {
  const [revealed,setRevealed] = useState(false);
  const attachments = [...(post.media_urls ?? []), ...(post.media_url ? [post.media_url] : [])];
  const links = [...new Set(attachments)].filter(address=>preview ? storageAttachment(address) : webUrl(address));
  if (!links.length) return null;

  const mediaClass = preview ? "max-h-72 w-full object-contain" : "max-h-[65vh] w-full object-contain";
  return <section aria-label={preview?"Media previews":"Thread attachments"}
    className={preview?"relative z-10 mt-4 space-y-3":"mt-5 space-y-4"}>
    {post.is_explicit && <button type="button" aria-expanded={revealed} onClick={()=>setRevealed(!revealed)}
      className="border border-white/20 px-3 py-2 text-sm text-[#E4FF00]">
      {revealed?"Hide explicit attachments":"Show explicit attachments"}
    </button>}
    {(!post.is_explicit || revealed) && <div className={preview && links.length>1?"grid gap-3 sm:grid-cols-2":"grid gap-4"}>
      {links.map((url,index)=>{
      const isUploaded = storageAttachment(url);
      const video = isUploaded && /\.(mp4|webm)$/i.test(url);
      return <figure key={url} className={preview?"min-w-0 overflow-hidden rounded border border-white/10 bg-black":"space-y-2"}>
        {video ? <video src={url} controls playsInline preload="metadata"
          aria-label={"Video attachment "+(index+1)} className={mediaClass+" block bg-black"}/>
        : isUploaded ? (
          // eslint-disable-next-line @next/next/no-img-element -- User uploads are served directly by Supabase.
          <img src={url} alt={"Image attachment "+(index+1)} loading="lazy"
            className={mediaClass+" block"}/>
        ) : null}
        {!preview && <figcaption><a href={url} target="_blank" rel="noopener noreferrer ugc" className="text-sm text-[#E4FF00] underline">
          Open attachment {index+1}
        </a></figcaption>}
      </figure>;
      })}
    </div>}
  </section>;
}
