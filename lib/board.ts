export const societies = ["bengaluru","tech-leaks","rent-watch","wage-theft","supply-chain","open-source-intel","the-basement"];
export type Author = {username: string | null; legacy_author?: string | null};
export type Post = Author & {
  id:string; title:string; channel:string; excerpt:string; body_text:string;
  media_url:string | null; created_at:string; is_explicit:boolean;
  signal:number; noise:number; replies:number;
};
export type Reply = Author & {id:string; content:string; created_at:string};

export async function api<T>(query = "", body?: object): Promise<T> {
  const res = await fetch("/api/board"+query, {
    cache:"no-store",
    ...(body && {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)})
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
