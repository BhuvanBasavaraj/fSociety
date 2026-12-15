import { Suspense } from "react";
import { Feed } from "@/app/components/Feed";
import { societies } from "@/lib/board";
import { notFound } from "next/navigation";

async function Society({params}:PageProps<"/s/[channel]">) {
  const {channel} = await params;
  if (!societies.includes(channel)) notFound();
  return <Feed key={channel} channel={channel}/>;
}

export default function SocietyPage(props:PageProps<"/s/[channel]">) {
  return <Suspense fallback={<p>Loading society…</p>}><Society {...props}/></Suspense>;
}
