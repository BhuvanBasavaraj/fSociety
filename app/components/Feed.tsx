"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import { motion, MotionConfig, type Variants } from "framer-motion";
import CreateThreadModal from "../components/CreateThreadModal";
import { Byline } from "@/app/components/Byline";
import Account, { useAccount } from "../components/Account";
import { api, type Society, type Post } from "@/lib/board";
import { CreateSociety, Wardens } from "./SocietyControls";
import { BoardSearch } from "./BoardSearch";
import { ThreadMedia } from "./ThreadMedia";

const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-mono" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });


/* ------------------------------------------------------------------ */
/* Data Types & Constants                                             */
/* ------------------------------------------------------------------ */

const SORTS = [
  { key: "hot", label: "HOT" },
  { key: "new", label: "NEW" },
] as const;
type SortKey = (typeof SORTS)[number]["key"];

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

const EASE = [0.22, 1, 0.36, 1] as const;
const feedVariants: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.1, delayChildren: 0.2 } } };

/* ------------------------------------------------------------------ */
/* Components (Logo, Sidebar, Cards)                                  */
/* ------------------------------------------------------------------ */

function Logo() {
  return (
    <div className="flex items-center gap-3 border-b border-white/10 px-6 py-6">
      <span aria-hidden className="society-mark"/>
      <span className="text-lg font-sans font-bold tracking-tighter text-white">fSociety</span>
    </div>
  );
}

function NavLink({ href, label, live, active }: { href: string; label: string; live?: number; active?: boolean }) {
  return (
    <Link href={href} className={`group relative flex items-center justify-between py-2.5 pl-6 pr-4 text-[13px] outline-none transition-colors ${active ? "bg-white/[0.04] text-white" : "text-zinc-500 hover:text-white"}`}>
      <span aria-hidden className={`absolute left-0 top-0 h-full w-[2px] origin-center bg-[#E4FF00] shadow-[0_0_10px_rgba(228,255,0,0.7)] transition-transform duration-200 group-hover:scale-y-100 ${active ? "scale-y-100" : "scale-y-0"}`} />
      <span className="flex items-center gap-2">{label}</span>
      {live !== undefined && <span className="text-[11px] tabular-nums text-zinc-600 transition-colors group-hover:text-[#E4FF00]">{live}</span>}
    </Link>
  );
}

function LeftSidebar({societies,joined,signedIn}:{societies:string[];joined:string[];signedIn:boolean}) {
  const pathname = usePathname();
  return (
    <motion.aside initial={{ x: -280, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.8, ease: EASE }} className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-black lg:flex">
      <Logo />
      <nav aria-label="Societies" tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto py-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#E4FF00]">
        <NavLink href="/board" label="Home" active={pathname === "/board"} />
        {signedIn && <>
          <div className="my-4 mx-6 border-t border-white/10" />
          <p className="px-6 pb-3 text-[10px] tracking-widest text-zinc-400 font-mono">JOINED SOCIETIES</p>
          {joined.length ? joined.map(slug=><NavLink key={slug} href={"/s/"+slug} label={"s/"+slug} active={pathname==="/s/"+slug}/>)
            : <p className="px-6 text-xs text-zinc-400">Join a society to see it here.</p>}
        </>}
        <div className="my-4 mx-6 border-t border-white/10" />
        <p className="px-6 pb-3 text-[10px] tracking-widest text-zinc-400 font-mono">DISCOVER SOCIETIES</p>
        {societies.map(c => <NavLink key={c} href={"/s/"+c} label={"s/"+c} active={pathname === "/s/"+c} />)}
      </nav>

      <div className="border-t border-white/10 p-6">
        <Link href="/intro" className="block w-full border border-white/10 py-2.5 text-center text-[10px] font-mono tracking-[0.25em] text-zinc-500 transition-all hover:border-[#E4FF00] hover:text-[#E4FF00] hover:shadow-[0_0_15px_rgba(228,255,0,0.15)]">
          LEAVE BOARD
        </Link>
      </div>
    </motion.aside>
  );
}

function ThreadCard({ t }: { t: Post }) {

  // Local state so the numbers update instantly when clicked
  const [signal, setSignal] = useState(t.signal);
  const [noise, setNoise] = useState(t.noise);
  const [hasVoted, setHasVoted] = useState(false);

  // The Compromised Intel Logic: If it has at least 3 votes and noise is over 60%
  const totalVotes = signal + noise;
  const isCompromised = totalVotes >= 3 && (noise / totalVotes) >= 0.6;

  const handleVote = async (e: React.MouseEvent, type: "signal" | "noise") => {
    e.preventDefault(); // IMPORTANT: Stops the <Link> from opening the thread page!
    if (hasVoted) return; // Prevent spam clicking

    setHasVoted(true);

    const setCount = type === "signal" ? setSignal : setNoise;
    setCount(count => count + 1);
    try {
      await api("",{action:"vote",thread:t.id,type});
    } catch {
      setCount(count => count - 1);
      setHasVoted(false);
      alert("Your vote could not be saved. Please try again.");
    }
  };

  return (
      <motion.article layout className={`group relative border border-white/10 bg-white/[0.01] transition-all duration-300 hover:border-[#E4FF00]/50 hover:bg-white/[0.03] cursor-pointer ${isCompromised ? 'opacity-40 grayscale hover:opacity-100' : ''}`}>

        {/* Compromised Warning Banner */}
        {isCompromised && (
          <div className="bg-red-500/20 text-red-500 text-[10px] px-6 py-1.5 font-mono tracking-[0.3em] uppercase text-center border-b border-red-500/20 font-bold">
            WARNING: HIGH NOISE RATIO — UNVERIFIED INTEL
          </div>
        )}

       <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-white/10 px-6 py-3 text-[10px] uppercase font-mono tracking-wider text-zinc-500">
          <span>THREAD <span className="text-zinc-400">#{t.id}</span>{t.locked && " · LOCKED"}{t.pinned && " · PINNED"}{t.removed && " · REMOVED"}</span>
          <span className="flex items-center gap-3">
            <Link className="relative z-10 normal-case hover:text-white" href={"/s/"+t.channel}>s/{t.channel}</Link>
            {/* THE NEW EXPLICIT TAG */}
            {!!t.is_explicit && <span className="text-red-500 font-bold drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">[ EXPLICIT ]</span>}
          </span>
        </header>

        <div className="px-6 py-5">
          <h2 className="text-[18px] font-semibold tracking-tight leading-snug text-zinc-100 group-hover:text-[#E4FF00] transition-colors" style={{ fontFamily: "var(--font-sans)" }}><Link className="after:absolute after:inset-0" href={"/thread/"+t.id}>{t.title}</Link></h2>
          <p className="mt-2 text-[14px] leading-relaxed text-zinc-400 line-clamp-3" style={{ fontFamily: "var(--font-sans)" }}>{t.excerpt}</p>
          <ThreadMedia post={t} preview/>
        </div>

        <footer className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 px-6 py-3 text-[10px] uppercase font-mono tracking-wider text-zinc-500">

          {/* THE NEW SIGNAL / NOISE BUTTONS */}
          <div className="relative z-10 flex items-center gap-3 border-r border-white/10 pr-6">
            <button onClick={(e) => handleVote(e, "signal")} disabled={hasVoted} className={`transition-colors ${hasVoted ? 'opacity-50 cursor-not-allowed' : 'hover:text-[#E4FF00] hover:shadow-[0_0_10px_rgba(228,255,0,0.5)]'}`}>
              [ SIGNAL: {signal} ]
            </button>
            <button onClick={(e) => handleVote(e, "noise")} disabled={hasVoted} className={`transition-colors ${hasVoted ? 'opacity-50 cursor-not-allowed' : 'hover:text-red-500 hover:shadow-[0_0_10px_rgba(239,68,68,0.5)]'}`}>
              [ NOISE: {noise} ]
            </button>
          </div>

          <span className="flex items-center gap-2">BY:<Byline author={t}/></span>
          <span>REPLIES: <span className="text-zinc-300">{t.replies}</span></span>
          <span className="ml-auto">{new Date(t.created_at).toLocaleDateString()}</span>
        </footer>
      </motion.article>
  );
}

export function Feed({channel,directory,showAdmin=false}:{channel?:string;directory:Society[];showAdmin?:boolean}) {
  const societies = directory.map(s=>s.slug);
  const society = directory.find(s=>s.slug===channel);
  const account = useAccount();
  const router = useRouter();
  const [sort, setSort] = useState<SortKey>("new");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [feed,setFeed] = useState<{key:string;threads:Post[];error?:string}>();
  const [memberships,setMemberships] = useState<{username:string;slugs:string[];error?:string}>();
  const [savingMembership,setSavingMembership] = useState<string>();
  const membershipInFlight = useRef(false);
  const [homeRevision,setHomeRevision] = useState(0);
  const [membershipError,setMembershipError] = useState("");
  const [showRemoved,setShowRemoved] = useState(false);
  const isWarden = society?.wardens.some(w=>w.username===account.name) ?? false;
  const removed = isWarden && showRemoved;
  const username = account.name;
  const currentMemberships = username && memberships?.username===username ? memberships : undefined;
  const joined = currentMemberships?.slugs ?? [];
  const query = channel ? "?channel="+encodeURIComponent(channel)+(removed?"&removed=1":"") : username ? "?home=1" : "";
  const key = query + "|" + (username ?? "") + "|" + (channel ? 0 : homeRevision);
  const currentFeed = feed?.key===key ? feed : undefined;
  const status = currentFeed ? currentFeed.error ?? "" : "Loading threads…";

  useEffect(()=>{
    if (!username) return;
    let active = true;
    api<string[]>("?memberships").then(slugs=>{
      if(active) setMemberships({username,slugs});
    }).catch(()=>{
      if(active) setMemberships({username,slugs:[],error:"Could not load your memberships. Refresh to retry."});
    });
    return ()=>{active=false};
  },[username,channel]);

  useEffect(()=>{
    if (!channel && username===undefined) return;
    let active = true;
    api<Post[]>(query).then(threads=>{
      if(active) setFeed({key,threads});
    }).catch(()=>{
      if(active) setFeed({key,threads:[],error:"Could not load threads. Refresh to retry."});
    });
    return ()=>{active=false};
  },[channel,key,query,username]);

  async function changeMembership(slug: string) {
    if (!username || !currentMemberships || currentMemberships.error || membershipInFlight.current) return;
    membershipInFlight.current = true;
    setSavingMembership(slug);
    setMembershipError("");
    const join = !joined.includes(slug);
    try {
      await api("",{action:"membership",username,society:slug,joined:join});
      setMemberships(current=>{
        if (current?.username!==username) return current;
        const slugs = current.slugs.filter(currentSlug=>currentSlug!==slug);
        if (join) slugs.push(slug);
        return {username,slugs:slugs.sort()};
      });
      setHomeRevision(revision=>revision+1);
    } catch(error) {
      setMembershipError(error instanceof Error ? error.message : "Could not update your membership.");
    } finally {
      membershipInFlight.current = false;
      setSavingMembership(undefined);
    }
  }

  const sortedThreads = useMemo(()=>[...(currentFeed?.threads ?? [])].sort((a,b)=>
    (channel ? Number(b.pinned)-Number(a.pinned) : 0) ||
    (sort==="new" ? 0 : (b.signal+b.replies-b.noise)-(a.signal+a.replies-a.noise))),[currentFeed,sort,channel]);

  return (
    <MotionConfig reducedMotion="user">
      <div className={`${mono.variable} ${sans.variable} flex h-screen overflow-hidden text-zinc-300 bg-black selection:bg-[#E4FF00] selection:text-black`}>
        <LeftSidebar societies={societies} joined={joined} signedIn={Boolean(username)}/>

        <main className="relative min-w-0 flex-1 overflow-y-auto [scrollbar-width:none]">
          <div className="relative z-10 mx-auto max-w-4xl px-6 pb-16 pt-8">

            <div className="flex flex-wrap items-center justify-between gap-4 pb-3">
              <CreateSociety username={account.name}/>
              <div className="flex items-center gap-4">
                {showAdmin && account.name && <Link href="/admin" className="text-xs text-[#E4FF00] hover:underline">Admin</Link>}
                <Account {...account}/>
              </div>
            </div>
            <BoardSearch societies={societies} username={username} joined={joined} pending={savingMembership}
              canChange={Boolean(currentMemberships && !currentMemberships.error)} onToggle={changeMembership}/>
            {(membershipError || currentMemberships?.error) && <p role="alert" className="mb-4 text-sm text-red-300">{membershipError || currentMemberships?.error}</p>}
            <nav aria-label="Societies" className="py-3 text-sm text-zinc-400 lg:hidden">
              <div className="flex gap-4 overflow-x-auto whitespace-nowrap pb-2">
                <Link href="/board">Home</Link>
                {joined.map(slug=><Link key={slug} href={"/s/"+slug}>s/{slug}</Link>)}
              </div>
              <details>
                <summary className="cursor-pointer">Discover societies</summary>
                <div className="mt-3 flex flex-wrap gap-3">
                  {societies.map(slug=><Link key={slug} href={"/s/"+slug}>s/{slug}</Link>)}
                </div>
              </details>
            </nav>
            <div className="sticky top-0 z-20 -mx-6 mb-8 flex flex-wrap gap-3 items-center justify-between border-b border-white/10 bg-black/80 px-6 py-4 backdrop-blur-md">
              <div>
                <h1 className="text-2xl font-bold tracking-tighter text-white font-sans">{channel ? "s/"+channel : username ? "Home feed" : "Live Feed"}</h1>
                <p className="mt-1 text-[10px] font-mono tracking-widest uppercase text-zinc-500">
                  {status || `${sortedThreads.length} THREADS`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                {channel && (username ? <button onClick={()=>changeMembership(channel)}
                  disabled={Boolean(savingMembership) || !currentMemberships || Boolean(currentMemberships.error)}
                  className="border border-[#E4FF00]/50 px-3 py-2 text-xs font-semibold text-[#E4FF00] disabled:opacity-50">
                  {savingMembership===channel?"Saving…":joined.includes(channel)?"Leave society":"Join society"}
                </button> : username===null && <Link href={"/login?back="+encodeURIComponent("/s/"+channel)}
                  className="border border-[#E4FF00]/50 px-3 py-2 text-xs font-semibold text-[#E4FF00]">Join society</Link>)}
                <div role="tablist" aria-label="Sort threads" className="flex gap-2 font-mono">
                  {SORTS.map((s) => {
                    const active = sort === s.key;
                    return (
                      <button key={s.key} role="tab" aria-selected={active} onClick={() => setSort(s.key)} className={`relative px-4 py-1.5 text-[10px] tracking-[0.2em] outline-none transition-colors ${active ? "text-black" : "text-zinc-500 hover:text-white"}`}>
                        {active && <motion.span layoutId="sort-pill" aria-hidden className="absolute inset-0 bg-[#E4FF00] shadow-[0_0_15px_rgba(228,255,0,0.3)]" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                        <span className="relative font-bold z-10">{s.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button disabled={account.name===undefined || !!status} onClick={() => setIsModalOpen(true)} className="bg-white/10 border border-white/20 text-white px-5 py-2 text-[10px] font-mono font-bold tracking-widest hover:bg-[#E4FF00] hover:text-black hover:border-[#E4FF00] hover:shadow-[0_0_20px_rgba(228,255,0,0.4)] transition-all duration-300">
                  + NEW THREAD
                </button>
              </div>
            </div>

            {society && <Wardens society={society} username={account.name}/>}
            {isWarden && <button aria-pressed={removed} className="mb-5 text-sm text-[#E4FF00] underline"
              onClick={()=>setShowRemoved(!removed)}>
              {removed?"Show active threads":"Show removed threads"}
            </button>}
            {!status && !sortedThreads.length && <p className="py-10 text-center text-zinc-400">
              {removed?"No removed threads.":!channel && username ? (joined.length?"No threads in your joined societies yet.":"Join a society from Discover societies to fill your home feed.") : "No threads yet. Start the first discussion."}
            </p>}
            <motion.div variants={feedVariants} initial="hidden" animate="show" className="flex flex-col gap-5">
                {sortedThreads.map((t) => (
                  <ThreadCard key={t.id} t={t} />
                ))}
            </motion.div>

          </div>
        </main>

        {isModalOpen && <CreateThreadModal isOpen societies={societies} username={account.name ?? null} initialChannel={channel}
          onClose={()=>setIsModalOpen(false)} onSubmit={post=>{
            if (!removed && (post.channel===channel || (!channel && (!username || joined.includes(post.channel))))) {
              setFeed(current=>current?.key===key ? {...current,threads:[post,...current.threads]} : current);
            }
            else router.push("/thread/"+post.id);
          }}/>}
      </div>
    </MotionConfig>
  );
}
