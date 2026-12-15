-- Apply after societies.sql in the Supabase SQL Editor.
begin;
create table if not exists public.fs_warden_applications (
  id uuid primary key default gen_random_uuid(),
  society text not null references public.fs_societies(slug),
  applicant text not null references public.fs_users(name) on delete cascade,
  questions jsonb not null,
  answers jsonb not null,
  evaluation jsonb not null,
  submitted_at timestamptz not null default now(),
  unique (society, applicant)
);
alter table public.fs_warden_applications enable row level security;
revoke all on public.fs_warden_applications from public, anon, authenticated, service_role;
grant select, insert on public.fs_warden_applications to service_role;
notify pgrst, 'reload schema';
commit;
