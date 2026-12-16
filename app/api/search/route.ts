import { NextRequest, NextResponse } from "next/server";
import { database, directory } from "@/lib/database";
import type { Post } from "@/lib/board";

type ThreadMatch = Pick<Post, "id" | "title" | "channel" | "excerpt" | "is_explicit">;
const resultLimit = 25;
const options = { headers: { "Cache-Control": "no-store" } };

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = params.get("type");
  const term = (params.get("q") ?? "").trim();
  if ((type !== "threads" && type !== "users") || term.length < 2 || term.length > 100) {
    return NextResponse.json({ error: "Enter 2–100 characters to search." }, { ...options, status: 400 });
  }

  // Search for the literal term, including punctuation, inside the selected column.
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  try {
    const db = database();
    if (type === "users") {
      const { data } = await db.from("fs_users").select("name").filter("name", "imatch", literal)
        .order("name").limit(resultLimit).throwOnError();
      return NextResponse.json(data, options);
    }

    const slugs = (await directory()).map(society => society.slug);
    const matches = new Map<string, ThreadMatch>();
    // Fill the results with title matches first, followed by matching summaries and text.
    for (const field of ["title", "excerpt", "body_text"]) {
      if (matches.size === resultLimit) break;
      for (let offset = 0; offset < slugs.length; offset += 100) {
        const { data } = await db.from("fs_threads").select("id,title,channel,excerpt,is_explicit")
          .eq("removed", false).is("deleted_at",null).in("channel", slugs.slice(offset, offset + 100))
          .filter(field, "imatch", literal).order("created_at", { ascending: false }).order("id")
          .limit(resultLimit * 2).throwOnError();
        for (const thread of data) {
          matches.set(thread.id, thread);
          if (matches.size === resultLimit) break;
        }
        if (matches.size === resultLimit) break;
      }
    }
    return NextResponse.json([...matches.values()], options);
  } catch {
    return NextResponse.json({ error: "Search could not load. Try again." }, { ...options, status: 503 });
  }
}
