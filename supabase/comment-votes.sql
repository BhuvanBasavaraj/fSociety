-- Apply after comment-replies.sql.
begin;
alter table public.fs_replies add column if not exists vote_score integer not null default 0;
create table if not exists public.fs_comment_votes (
  reply_id text not null references public.fs_replies(id) on delete cascade,
  username text not null references public.fs_users(name) on delete cascade,
  value smallint not null check (value in (-1,1)),
  primary key (reply_id,username)
);
create index if not exists fs_comment_votes_by_user on public.fs_comment_votes (username,reply_id);
alter table public.fs_comment_votes enable row level security;
revoke all on public.fs_comment_votes from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.fs_comment_votes to service_role;
grant update (vote_score) on public.fs_replies to service_role;

create or replace function public.fs_update_comment_score() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='DELETE' then
    update public.fs_replies set vote_score=vote_score-old.value where id=old.reply_id;
  elsif tg_op='INSERT' then
    update public.fs_replies set vote_score=vote_score+new.value where id=new.reply_id;
  else
    update public.fs_replies set vote_score=vote_score+new.value-old.value where id=new.reply_id;
  end if;
  return null;
end $$;
create or replace trigger fs_comment_score after insert or update of value or delete on public.fs_comment_votes
for each row execute function public.fs_update_comment_score();

create or replace function public.fs_set_comment_vote(thread_key text,comment_key text,voter text,direction smallint)
returns integer language plpgsql security invoker set search_path='' as $$
declare current_score integer;
begin
  if direction is null or direction not in (-1,0,1) then
    raise exception 'Invalid vote' using errcode='PT400';
  end if;
  perform 1 from public.fs_threads where id=thread_key and not removed for share;
  if not found then raise exception 'Thread unavailable' using errcode='PT404'; end if;
  perform 1 from public.fs_replies where id=comment_key and thread_id=thread_key and not removed for update;
  if not found then raise exception 'Comment unavailable' using errcode='PT404'; end if;
  if direction=0 then
    delete from public.fs_comment_votes where reply_id=comment_key and username=voter;
  else
    insert into public.fs_comment_votes(reply_id,username,value) values(comment_key,voter,direction)
    on conflict (reply_id,username) do update set value=excluded.value;
  end if;
  select vote_score into current_score from public.fs_replies where id=comment_key;
  return current_score;
end $$;
revoke all on function public.fs_set_comment_vote(text,text,text,smallint) from public,anon,authenticated;
grant execute on function public.fs_set_comment_vote(text,text,text,smallint) to service_role;
notify pgrst,'reload schema';
commit;
