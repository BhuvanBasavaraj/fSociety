export type Society = { slug: string; founder: string | null; wardens: { username: string }[] };
export function societySlug(input:string) {
  return input.trim().toLowerCase().replace(/^s\//, "").replace(/\s+/g, "-");
}
export type Author = {username: string | null; legacy_author?: string | null};
export type Post = Author & {
  id:string; title:string; channel:string; excerpt:string; body_text:string;
  media_url:string | null; media_urls?:string[]; created_at:string; is_explicit:boolean;
  signal:number; noise:number; replies:number; locked:boolean; pinned:boolean; removed:boolean;
  edited_at?:string|null; deleted_at?:string|null;
};
export type CommentVote = -1 | 0 | 1;
export type Reply = Author & {
  id:string; content:string; created_at:string; removed:boolean; parent_id:string | null;
  vote_score:number; viewer_vote?:CommentVote;
  edited_at?:string|null; deleted_at?:string|null;
};

export async function api<T>(query = "", body?: object): Promise<T> {
  const res = await fetch("/api/board"+query, {
    cache:"no-store",
    ...(body && {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)})
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
