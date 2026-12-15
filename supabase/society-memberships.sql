-- Apply after societies.sql.
begin;
create table if not exists public.fs_society_memberships (
  username text not null references public.fs_users(name) on delete cascade,
  society text not null references public.fs_societies(slug) on delete cascade,
  primary key (username, society)
);
alter table public.fs_society_memberships enable row level security;
revoke all on public.fs_society_memberships from public, anon, authenticated, service_role;
grant select, insert, delete on public.fs_society_memberships to service_role;
notify pgrst, 'reload schema';
commit;
