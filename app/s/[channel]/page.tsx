import { Suspense } from "react";
import { Feed } from "@/app/components/Feed";
import { directory } from "@/lib/database";
import { connection } from "next/server";
import { notFound } from "next/navigation";

async function Society({params}:PageProps<"/s/[channel]">) {
  const {channel} = await params;
  await connection();
  const societies = await directory();
  if (!societies.some(s=>s.slug===channel)) notFound();
  return <Feed key={channel} channel={channel} directory={societies}/>;
}

export default function SocietyPage(props:PageProps<"/s/[channel]">) {
  return <Suspense fallback={<p>Loading society…</p>}><Society {...props}/></Suspense>;
}
