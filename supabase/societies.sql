-- Run once in the Supabase SQL Editor after board.sql.
begin;

create table if not exists public.fs_societies (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 32),
  founder text references public.fs_users(name),
  created_at timestamptz not null default now()
);
create table if not exists public.fs_wardens (
  society text references public.fs_societies(slug) on delete cascade,
  username text references public.fs_users(name) on delete cascade,
  primary key (society, username)
);
alter table public.fs_societies enable row level security;
alter table public.fs_wardens enable row level security;
revoke all on public.fs_societies, public.fs_wardens from public, anon, authenticated;
grant select, insert on public.fs_societies, public.fs_wardens to service_role;

insert into public.fs_societies (slug) values
  ('ahmedabad'), ('bengaluru'), ('bhopal'), ('bhubaneswar'), ('chandigarh'),
  ('chennai'), ('coimbatore'), ('delhi'), ('gurugram'), ('guwahati'),
  ('hyderabad'), ('indore'), ('jaipur'), ('kanpur'), ('kochi'), ('kolkata'),
  ('lucknow'), ('mumbai'), ('mysuru'), ('nagpur'), ('noida'), ('patna'),
  ('pune'), ('ranchi'), ('surat'), ('thiruvananthapuram'), ('vadodara'),
  ('varanasi'), ('visakhapatnam')
on conflict do nothing;

-- Grant the first Warden role in the same transaction as society creation.
create or replace function public.fs_add_founder() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.fs_wardens (society, username) values (new.slug, new.founder);
  return new;
end $$;
create or replace trigger fs_society_founder after insert on public.fs_societies
for each row when (new.founder is not null) execute function public.fs_add_founder();

alter table public.fs_threads add column if not exists locked boolean not null default false;
grant update (locked) on public.fs_threads to service_role;
create or replace function public.fs_check_thread_lock() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (select locked from public.fs_threads where id = new.thread_id for share) then
    raise exception 'Thread locked' using errcode = 'PT409';
  end if;
  return new;
end $$;
create or replace trigger fs_check_reply before insert on public.fs_replies
for each row execute function public.fs_check_thread_lock();
notify pgrst, 'reload schema';
commit;
