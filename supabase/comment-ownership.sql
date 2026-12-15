-- Apply after comment-votes.sql.
begin;
alter table public.fs_replies
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;
grant update (content, edited_at, deleted_at) on public.fs_replies to service_role;

create or replace function public.fs_check_reply_parent() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.parent_id is not null then
    perform 1 from public.fs_replies
      where thread_id=new.thread_id and id=new.parent_id and not removed and deleted_at is null for share;
    if not found then
      raise exception 'This comment is unavailable for replies' using errcode='PT404';
    end if;
  end if;
  return new;
end $$;

create or replace function public.fs_set_comment_vote(thread_key text,comment_key text,voter text,direction smallint)
returns integer language plpgsql security invoker set search_path='' as $$
declare current_score integer;
begin
  if direction is null or direction not in (-1,0,1) then
    raise exception 'Invalid vote' using errcode='PT400';
  end if;
  perform 1 from public.fs_threads where id=thread_key and not removed for share;
  if not found then raise exception 'Thread unavailable' using errcode='PT404'; end if;
  perform 1 from public.fs_replies
    where id=comment_key and thread_id=thread_key and not removed and deleted_at is null for update;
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
notify pgrst,'reload schema';
commit;
