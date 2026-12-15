-- Apply after warden-admin.sql.
begin;
alter table public.fs_replies add column if not exists parent_id text;
create unique index if not exists fs_reply_thread_id on public.fs_replies (thread_id,id);
create index if not exists fs_reply_parent on public.fs_replies (thread_id,parent_id);
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.fs_replies'::regclass and conname='fs_reply_parent_thread') then
    alter table public.fs_replies add constraint fs_reply_parent_thread
      foreign key (thread_id,parent_id) references public.fs_replies (thread_id,id) on delete cascade;
  end if;
end $$;

create or replace function public.fs_check_reply_parent() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.parent_id is not null then
    perform 1 from public.fs_replies
      where thread_id=new.thread_id and id=new.parent_id and not removed for share;
    if not found then
      raise exception 'This comment is unavailable for replies' using errcode='PT404';
    end if;
  end if;
  return new;
end $$;
create or replace trigger fs_reply_parent_available before insert on public.fs_replies
  for each row execute function public.fs_check_reply_parent();
notify pgrst,'reload schema';
commit;
