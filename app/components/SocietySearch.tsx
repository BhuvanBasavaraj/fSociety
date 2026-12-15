"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { societySlug } from "@/lib/board";

type SearchProps = {
  societies: string[];
  joined: string[];
  username?: string | null;
  pending?: string;
  canChange: boolean;
  onToggle: (slug: string) => void;
};

function searchKey(input: string) {
  return societySlug(input).replaceAll("-", "");
}

export function SocietySearch({ societies, joined, username, pending, canChange, onToggle }: SearchProps) {
  const [query, setQuery] = useState("");
  const phrase = searchKey(query);
  const results = phrase ? societies.filter(slug => searchKey(slug).includes(phrase)) : [];
  results.sort((first, second) =>
    Number(!searchKey(first).startsWith(phrase)) - Number(!searchKey(second).startsWith(phrase)) ||
    first.localeCompare(second));

  return (
    <section aria-label="Society search" className="mb-4">
      <div className="flex items-center gap-3 border border-white/15 bg-zinc-950 px-4 focus-within:border-[#E4FF00]">
        <Search aria-hidden size={17} className="shrink-0 text-zinc-400"/>
        <label htmlFor="society-search" className="sr-only">Search societies</label>
        <input id="society-search" type="search" placeholder="Search societies" autoComplete="off"
          value={query} onChange={event=>setQuery(event.target.value)}
          onKeyDown={event=>{if(event.key==="Escape") setQuery("");}}
          className="min-w-0 flex-1 py-3 text-sm text-white outline-none [&::-webkit-search-cancel-button]:hidden"/>
        {query && <button type="button" aria-label="Clear search" onClick={()=>{
          setQuery("");
          document.getElementById("society-search")?.focus();
        }} className="rounded p-1 text-zinc-400 hover:text-white"><X size={16}/></button>}
      </div>
      {phrase && <div className="border border-t-0 border-white/15 bg-zinc-950">
        <p role="status" aria-live="polite" className="px-4 py-2 text-xs text-zinc-400">
          {results.length ? `${results.length} ${results.length===1?"society":"societies"} found` : "No societies match your search."}
        </p>
        {results.length>0 && <ul aria-label="Matching societies" className="max-h-64 overflow-y-auto">
          {results.map(slug=>{
            const isJoined = joined.includes(slug);
            return <li key={slug} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-2">
              <Link href={"/s/"+slug} className="break-all py-1 text-sm text-zinc-100 hover:text-[#E4FF00]">s/{slug}</Link>
              {username ? <button type="button" aria-label={`${isJoined?"Leave":"Join"} s/${slug}`}
                disabled={!canChange || Boolean(pending)} onClick={()=>onToggle(slug)}
                className="border border-[#E4FF00]/40 px-3 py-1.5 text-xs font-semibold text-[#E4FF00] disabled:opacity-50">
                {pending===slug?"Saving…":isJoined?"Leave":"Join"}
              </button> : username===null &&
                <Link href={"/login?back="+encodeURIComponent("/s/"+slug)}
                  aria-label={`Log in to join s/${slug}`} className="text-xs text-[#E4FF00] hover:underline">Log in to join</Link>}
            </li>;
          })}
        </ul>}
      </div>}
    </section>
  );
}
