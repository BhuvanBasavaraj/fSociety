-- Apply after warden-applications.sql.
begin;
create table if not exists public.fs_admins (
  username text primary key references public.fs_users(name) on delete cascade
);
alter table public.fs_admins enable row level security;
revoke all on public.fs_admins from public, anon, authenticated, service_role;
grant select on public.fs_admins to service_role;

alter table public.fs_warden_applications
  add column if not exists status text not null default 'pending' check (status in ('pending','approved','rejected')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by text references public.fs_users(name) on delete set null;
grant update (status, reviewed_at, reviewed_by) on public.fs_warden_applications to service_role;

create or replace function public.fs_review_warden(application_id uuid, reviewer text, decision text)
returns text language plpgsql security invoker set search_path = '' as $$
declare application public.fs_warden_applications%rowtype;
begin
  if not exists (select 1 from public.fs_admins where username = reviewer) then
    raise exception 'Admin access required' using errcode = 'PT403';
  end if;
  if decision is null or decision not in ('approved','rejected') then
    raise exception 'Invalid decision' using errcode = 'PT400';
  end if;
  select * into application from public.fs_warden_applications where id = application_id for update;
  if not found then raise exception 'Application not found' using errcode = 'PT404'; end if;
  if application.status = decision then return decision; end if;
  if application.status <> 'pending' then
    raise exception 'Already reviewed' using errcode = 'PT409';
  end if;
  if decision = 'approved' then
    insert into public.fs_wardens (society, username) values (application.society, application.applicant)
    on conflict do nothing;
  end if;
  update public.fs_warden_applications set status = decision, reviewed_by = reviewer, reviewed_at = now()
  where id = application_id;
  return decision;
end $$;
revoke all on function public.fs_review_warden(uuid,text,text) from public, anon, authenticated;
grant execute on function public.fs_review_warden(uuid,text,text) to service_role;

alter table public.fs_threads
  add column if not exists removed boolean not null default false,
  add column if not exists pinned boolean not null default false;
alter table public.fs_replies add column if not exists removed boolean not null default false;
grant update (removed, pinned) on public.fs_threads to service_role;
grant update (removed) on public.fs_replies to service_role;

create table if not exists public.fs_society_bans (
  society text references public.fs_societies(slug) on delete cascade,
  username text references public.fs_users(name) on delete cascade,
  primary key (society, username)
);
alter table public.fs_society_bans enable row level security;
revoke all on public.fs_society_bans from public, anon, authenticated, service_role;
grant select, insert, delete on public.fs_society_bans to service_role;

create or replace function public.fs_guard_thread_post() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.fs_society_bans where society=new.channel and username=new.username) then
    raise exception 'Posting suspended in this society' using errcode='PT403';
  end if;
  return new;
end $$;
create or replace trigger fs_guard_thread_post before insert on public.fs_threads
for each row execute function public.fs_guard_thread_post();

create or replace function public.fs_check_thread_lock() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare thread public.fs_threads%rowtype;
begin
  select * into thread from public.fs_threads where id=new.thread_id for share;
  if thread.locked or thread.removed then
    raise exception 'Replies are closed' using errcode='PT409';
  end if;
  if exists (select 1 from public.fs_society_bans where society=thread.channel and username=new.username) then
    raise exception 'Posting suspended in this society' using errcode='PT403';
  end if;
  return new;
end $$;
notify pgrst,'reload schema';
commit;
