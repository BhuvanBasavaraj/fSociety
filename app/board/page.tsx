import { Feed } from "../components/Feed";
import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { database, directory, isAdmin, viewer } from "@/lib/database";

async function Board() {
  await connection();
  const session = (await cookies()).get("fs_session")?.value ?? "";
  const db = database();
  const [societies,admin] = await Promise.all([directory(),viewer(db,session).then(name=>isAdmin(db,name))]);
  return <Feed directory={societies} showAdmin={admin}/>;
}

export default function BoardPage() {
  return <Suspense fallback={<p>Loading societies…</p>}><Board/></Suspense>;
}
