import { NextRequest, NextResponse } from "next/server";
import { database } from "@/lib/database";
import { randomUUID } from "node:crypto";
import { attachmentBytes, attachmentFormats } from "@/lib/thread-media";

export async function POST(req:NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.protocol+"//"+req.headers.get("host"))
    return NextResponse.json({error:"Invalid origin"},{status:403});
  const limit = attachmentBytes;
  if (Number(req.headers.get("content-length") || Infinity)>limit+4096)
    return NextResponse.json({error:"Upload up to 10 MB."},{status:413});
  try {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || !Object.hasOwn(attachmentFormats,file.type) || !file.size || file.size>limit)
      return NextResponse.json({error:"Use JPEG, PNG, GIF, WebP, MP4 or WebM up to 10 MB."},{status:400});
    const bucket = database().storage.from("evidence-vault");
    const path = randomUUID()+"."+attachmentFormats[file.type as keyof typeof attachmentFormats];
    const {error} = await bucket.upload(path,file,{contentType:file.type});
    if (error) throw error;
    return NextResponse.json({url:bucket.getPublicUrl(path).data.publicUrl});
  } catch {
    return NextResponse.json({error:"Supabase storage is unavailable."},{status:503});
  }
}
