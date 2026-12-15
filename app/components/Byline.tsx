import Link from "next/link";
import type { Author } from "@/lib/board";

export function Byline({author}:{author:Author}) {
  return author.username
    ? <Link prefetch={false} className="relative z-10 normal-case font-mono text-[#E4FF00] hover:underline" href={"/u/"+author.username}>@{author.username}</Link>
    : <span className="normal-case text-zinc-400">{author.legacy_author || "Anonymous"}</span>;
}
