import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import Link from "next/link";
import { database, isAdmin, pages, viewer } from "@/lib/database";
import { ReviewApplication, type Application } from "./ReviewApplication";

async function Queue() {
  await connection();
  const db = database();
  const session = (await cookies()).get("fs_session")?.value ?? "";
  const username = await viewer(db,session);
  if (!username) return <Link href="/login?back=/admin" className="text-[#E4FF00] underline">Log in to review applications</Link>;
  if (!await isAdmin(db,username)) return <p>Administrator access is required.</p>;

  const applications = await pages<Application>((from,to)=>db.from("fs_warden_applications")
    .select("id,society,applicant,status,submitted_at,reviewed_at,reviewed_by,questions,answers,evaluation")
    .order("submitted_at",{ascending:false}).order("id").range(from,to));
  const pending = applications.filter(application=>application.status==="pending");
  return <>
    <p className="mb-6 text-sm text-zinc-400">Use model scores alongside the written answers. Approval grants Warden permissions for the application’s society.</p>
    <h2 className="mb-3 text-lg font-semibold">Pending · {pending.length}</h2>
    {!pending.length && <p className="text-sm text-zinc-400">No pending applications.</p>}
    {pending.map(application=><ReviewApplication key={application.id} application={application} username={username}/>)}
    <h2 className="mb-3 mt-10 text-lg font-semibold">Review history</h2>
    {applications.filter(application=>application.status!=="pending").map(application=>
      <ReviewApplication key={application.id} application={application} username={username}/>)}
  </>;
}

export default function AdminPage() {
  return <main className="mx-auto w-full max-w-4xl px-5 py-10">
    <Link href="/board" className="text-sm text-zinc-400 hover:text-white">← Back to board</Link>
    <h1 className="mb-5 mt-5 text-3xl font-bold">Warden applications</h1>
    <Suspense fallback={<p>Loading applications…</p>}><Queue/></Suspense>
  </main>;
}
