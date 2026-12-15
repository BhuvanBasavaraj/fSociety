-- Apply after board.sql.
begin;
alter table public.fs_threads
  add column if not exists media_urls text[] not null default '{}'
    check (cardinality(media_urls) <= 4);
notify pgrst, 'reload schema';
commit;
