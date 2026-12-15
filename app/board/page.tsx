import { Feed } from "../components/Feed";
import { Suspense } from "react";
import { connection } from "next/server";
import { directory } from "@/lib/database";

async function Board() {
  await connection();
  return <Feed directory={await directory()}/>;
}

export default function BoardPage() {
  return <Suspense fallback={<p>Loading societies…</p>}><Board/></Suspense>;
}
