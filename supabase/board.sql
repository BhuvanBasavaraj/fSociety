-- Run in the Supabase SQL Editor. Existing public.threads and replies stay intact.
begin;
create table if not exists public.fs_users (
  name text primary key check (name ~ '^[a-z0-9_]{3,24}$' and name <> 'anonymous'),
  salt text not null, password_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.fs_sessions (
  digest text primary key, username text not null references public.fs_users(name) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists fs_expiry on public.fs_sessions(expires_at);
create table if not exists public.fs_threads (
  id text primary key, channel text not null, title text not null, excerpt text not null,
  body_text text, media_url text, is_explicit boolean not null default false,
  created_at timestamptz not null default now(), username text references public.fs_users(name),
  legacy_author text, signal integer not null default 0, noise integer not null default 0
);
create table if not exists public.fs_replies (
  id text primary key, thread_id text not null references public.fs_threads(id),
  content text not null, created_at timestamptz not null default now(),
  username text references public.fs_users(name), legacy_author text
);
create index if not exists fs_discussion on public.fs_replies(thread_id,created_at);
create index if not exists fs_author on public.fs_threads(username,created_at);
create index if not exists fs_comments on public.fs_replies(username,created_at);

alter table public.fs_users enable row level security;
alter table public.fs_sessions enable row level security;
alter table public.fs_threads enable row level security;
alter table public.fs_replies enable row level security;
revoke all on public.fs_users,public.fs_sessions,public.fs_threads,public.fs_replies from public,anon,authenticated;
grant select,insert on public.fs_users,public.fs_threads,public.fs_replies to service_role;
grant select,insert,delete on public.fs_sessions to service_role;
grant update(signal,noise) on public.fs_threads to service_role;

create or replace function public.fs_vote(post_id text,kind text) returns void
language sql security invoker set search_path = '' as $$
  update public.fs_threads set signal=signal+(kind='signal')::integer,
    noise=noise+(kind='noise')::integer where id=post_id and kind in ('signal','noise');
$$;
revoke all on function public.fs_vote(text,text) from public,anon,authenticated;
grant execute on function public.fs_vote(text,text) to service_role;

-- Copy legacy posts once without assigning an unverified identity to a new account.
do $$
begin
  if to_regclass('public.threads') is not null then
    insert into public.fs_threads(id,channel,title,excerpt,body_text,media_url,is_explicit,created_at,legacy_author,signal,noise)
    select t.id::text,t.channel,t.title,coalesce(t.excerpt,''),to_jsonb(t)->>'body_text',
      to_jsonb(t)->>'media_url',coalesce((to_jsonb(t)->>'is_explicit')::boolean,false),
      coalesce(t.created_at,now()),to_jsonb(t)->>'author',coalesce((to_jsonb(t)->>'signal')::integer,0),
      coalesce((to_jsonb(t)->>'noise')::integer,0) from public.threads t on conflict do nothing;
    if to_regclass('public.replies') is not null then
      insert into public.fs_replies(id,thread_id,content,created_at,legacy_author)
      select 'legacy-'||r.id::text,r.thread_id::text,r.content,coalesce(r.created_at,now()),to_jsonb(r)->>'author'
      from public.replies r join public.fs_threads t on t.id=r.thread_id::text on conflict do nothing;
    end if;
  end if;
end $$;
insert into storage.buckets(id,name,public) values ('evidence-vault','evidence-vault',true)
on conflict (id) do nothing;
notify pgrst, 'reload schema';
commit;
