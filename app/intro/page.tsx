"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { IBM_Plex_Mono } from "next/font/google";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const YELLOW = "#FEE500";
const BG = "#0A0B0E";

type BootLine = { text: string; tone: "accent" | "dim" };

const BOOT_LINES: BootLine[] = [
  { text: "fSociety", tone: "accent" },
  { text: "Public discussion board", tone: "dim" },
  { text: "Join a society as a guest or with a username.", tone: "dim" },
];

/** Blinking block cursor. */
function Cursor() {
  return (
    <motion.span
      aria-hidden
      className="ml-1 inline-block h-[1em] w-[0.6em] translate-y-[0.15em]"
      style={{ backgroundColor: YELLOW }}
      animate={{ opacity: [1, 1, 0, 0] }}
      transition={{
        duration: 1,
        repeat: Infinity,
        times: [0, 0.5, 0.5, 1],
        ease: "linear",
      }}
    />
  );
}

/** Types out `text` by animating a character counter. */
function TypedLine({
  text,
  speed = 0.032,
  onDone,
}: {
  text: string;
  speed?: number;
  onDone: () => void;
}) {
  const reduce = useReducedMotion();
  const count = useMotionValue(0);
  const visible = useTransform(count, (v) => text.slice(0, Math.round(v)));
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const controls = animate(count, text.length, {
      duration: reduce ? 0 : text.length * speed,
      ease: "linear",
      onComplete: () => doneRef.current(),
    });
    return () => controls.stop();
  }, [count, text, speed, reduce]);

  return <motion.span>{visible}</motion.span>;
}

export default function LandingPage() {
  const [step, setStep] = useState(0); // index of the line currently typing
  const bootDone = step >= BOOT_LINES.length;

  return (
    <main
      className={`${mono.className} relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16 text-sm text-zinc-300 sm:text-base`}
      style={{
        backgroundColor: BG,
        backgroundImage:
          "repeating-linear-gradient(to bottom, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 4px)",
      }}
    >
      {/* Vignette keeps focus on the terminal */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.65) 100%)",
        }}
      />

      {/* Corner readouts */}
      <div
        aria-hidden
        className="absolute left-5 top-5 text-[11px] tracking-widest text-zinc-600"
      >
        fSOCIETY // NODE-07
      </div>
      <section className="relative z-10 w-full max-w-xl">
        {/* Boot log */}
        <div className="space-y-2" aria-live="polite">
          {BOOT_LINES.map((line, i) => {
            if (i > step) return null;
            const color = line.tone === "accent" ? YELLOW : undefined;
            const isCurrent = i === step;
            return (
              <p
                key={line.text}
                className={line.tone === "dim" ? "text-zinc-500" : "font-medium"}
                style={{ color }}
              >
                <span className="mr-3 select-none text-zinc-600">&gt;</span>
                {isCurrent ? (
                  <TypedLine text={line.text} onDone={() => setStep((s) => s + 1)} />
                ) : (
                  line.text
                )}
                {isCurrent && !bootDone && <Cursor />}
              </p>
            );
          })}
        </div>

        <Link
          href="/board"
          className="mt-12 block border border-[#FEE500] px-6 py-4 text-center text-sm font-bold tracking-[0.3em] text-[#FEE500] hover:bg-[#FEE500] hover:text-black focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          RETURN TO BOARD
        </Link>
      </section>
    </main>
  );
}
