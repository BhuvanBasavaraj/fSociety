import { NextRequest, NextResponse } from "next/server";
import { database } from "@/lib/database";
import { randomUUID } from "node:crypto";

const formats = new Map([
  ["image/jpeg","jpg"],["image/png","png"],["image/webp","webp"],["image/gif","gif"],
  ["video/mp4","mp4"],["video/webm","webm"]
]);

export async function POST(req:NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.protocol+"//"+req.headers.get("host"))
    return NextResponse.json({error:"Invalid origin"},{status:403});
  const limit = 10*1024*1024;
  if (Number(req.headers.get("content-length") || Infinity)>limit+4096)
    return NextResponse.json({error:"Upload up to 10 MB."},{status:413});
  try {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || !formats.has(file.type) || file.size>limit)
      return NextResponse.json({error:"Use JPEG, PNG, GIF, WebP, MP4 or WebM up to 10 MB."},{status:400});
    const bucket = database().storage.from("evidence-vault");
    const path = randomUUID()+"."+formats.get(file.type);
    const {error} = await bucket.upload(path,file,{contentType:file.type});
    if (error) throw error;
    return NextResponse.json({url:bucket.getPublicUrl(path).data.publicUrl});
  } catch {
    return NextResponse.json({error:"Supabase storage is unavailable."},{status:503});
  }
}
