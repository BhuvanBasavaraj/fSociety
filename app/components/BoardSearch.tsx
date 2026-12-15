"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { societySlug, type Post } from "@/lib/board";

const tabs = ["Societies", "Threads", "Users"] as const;
type SearchTab = typeof tabs[number];
type ThreadMatch = Pick<Post, "id" | "title" | "channel" | "excerpt" | "is_explicit">;
type RemoteMatch = ThreadMatch | {name:string};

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

export function BoardSearch({ societies, joined, username, pending, canChange, onToggle }: SearchProps) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<SearchTab>("Societies");
  const [response, setResponse] = useState<{key:string;matches:RemoteMatch[];error?:string}>();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const tabButtons = useRef<(HTMLButtonElement|null)[]>([]);
  const phrase = searchKey(query);
  const results = tab==="Societies" && phrase ? societies.filter(slug => searchKey(slug).includes(phrase)) : [];
  results.sort((first, second) =>
    Number(!searchKey(first).startsWith(phrase)) - Number(!searchKey(second).startsWith(phrase)) ||
    first.localeCompare(second));
  const term = tab==="Users" ? query.trim().replace(/^@/,"").trim() : query.trim();
  const key = tab+":"+term;
  const remote = response?.key===key ? response : undefined;

  useEffect(()=>{
    if (tab==="Societies" || term.length<2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async ()=>{
      try {
        const params = new URLSearchParams({type:tab.toLowerCase(),q:term});
        const result = await fetch("/api/search?"+params, {signal:controller.signal});
        if (!result.ok) throw new Error();
        const matches:RemoteMatch[] = await result.json();
        if (!controller.signal.aborted) setResponse({key,matches});
      } catch {
        if (!controller.signal.aborted) setResponse({key,matches:[],error:"Search could not load. Try again."});
      }
    },250);
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[key,tab,term]);

  return (
    <section aria-label="Search" className="mb-4">
      <div className="flex items-center gap-3 border border-white/15 bg-zinc-950 px-4 focus-within:border-[#E4FF00]">
        <Search aria-hidden size={17} className="shrink-0 text-zinc-400"/>
        <label htmlFor={id+"-query"} className="sr-only">Search {tab.toLowerCase()}</label>
        <input ref={input} id={id+"-query"} type="search" placeholder={"Search "+tab.toLowerCase()} autoComplete="off" maxLength={100}
          value={query} onChange={event=>setQuery(event.target.value)}
          onKeyDown={event=>{if(event.key==="Escape") setQuery("");}}
          className="min-w-0 flex-1 py-3 text-sm text-white outline-none [&::-webkit-search-cancel-button]:hidden"/>
        {query && <button type="button" aria-label="Clear search" onClick={()=>{
          setQuery("");
          input.current?.focus();
        }} className="rounded p-1 text-zinc-400 hover:text-white"><X size={16}/></button>}
      </div>
      <div role="tablist" aria-label="Search categories" className="flex border-x border-b border-white/15 bg-zinc-950">
        {tabs.map((category,index)=><button key={category} role="tab" type="button" id={id+"-"+category}
          ref={element=>{tabButtons.current[index]=element;}} tabIndex={tab===category?0:-1}
          aria-selected={tab===category} aria-controls={id+"-results"} onClick={()=>setTab(category)}
          onKeyDown={event=>{
            const targets:Record<string,number> = {
              ArrowLeft:(index+tabs.length-1)%tabs.length,
              ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1,
            };
            const next = targets[event.key];
            if (next===undefined) return;
            event.preventDefault();
            setTab(tabs[next]);
            tabButtons.current[next]?.focus();
          }}
          className={`flex-1 border-b-2 px-3 py-2 text-sm focus-visible:outline-[#E4FF00] ${tab===category?"border-[#E4FF00] text-[#E4FF00]":"border-transparent text-zinc-400 hover:text-white"}`}>
          {category}
        </button>)}
      </div>
      <div id={id+"-results"} role="tabpanel" aria-labelledby={id+"-"+tab}>
      {tab==="Societies" && phrase && <div className="border border-t-0 border-white/15 bg-zinc-950">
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
      {tab!=="Societies" && term && <div className="border border-t-0 border-white/15 bg-zinc-950">
        <p role="status" className="px-4 py-2 text-xs text-zinc-400">
          {term.length<2 ? "Enter at least 2 characters." : !remote ? "Searching…" :
            remote.error ?? (remote.matches.length ? `Showing ${remote.matches.length} ${remote.matches.length===1?tab==="Threads"?"thread":"user":tab.toLowerCase()}` : `No matching ${tab.toLowerCase()}.`)}
        </p>
        {!!remote?.matches.length && <ul aria-label={`Matching ${tab.toLowerCase()}`} className="max-h-64 overflow-y-auto">
          {remote.matches.map(match=>"title" in match ?
            <li key={match.id} className="border-t border-white/10 px-4 py-3">
              <Link href={"/thread/"+encodeURIComponent(match.id)} className="break-words text-sm font-semibold text-zinc-100 hover:text-[#E4FF00]">{match.title}</Link>
              <p className="mt-1 text-xs text-zinc-400">s/{match.channel}{match.is_explicit?" · Explicit":""}</p>
              {!match.is_explicit && <p className="mt-1 line-clamp-2 break-words text-xs text-zinc-400">{match.excerpt}</p>}
            </li> :
            <li key={match.name} className="border-t border-white/10 px-4 py-3">
              <Link href={"/u/"+encodeURIComponent(match.name)} className="text-sm text-zinc-100 hover:text-[#E4FF00]">@{match.name}</Link>
            </li>)}
        </ul>}
      </div>}
      </div>
    </section>
  );
}
