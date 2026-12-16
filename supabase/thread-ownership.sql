-- Apply after comment-ownership.sql.
begin;
alter table public.fs_threads
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;
grant update (title, excerpt, body_text, media_url, media_urls, edited_at, deleted_at) on public.fs_threads to service_role;

create or replace function public.fs_vote(post_id text,kind text) returns void
language sql security invoker set search_path = '' as $$
  update public.fs_threads
  set signal=signal+(kind='signal')::integer, noise=noise+(kind='noise')::integer
  where id=post_id and kind in ('signal','noise') and not removed and deleted_at is null;
$$;
notify pgrst,'reload schema';
commit;
