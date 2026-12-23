alter table public.profiles
  add column if not exists last_seen_at timestamptz;

create or replace function public.touch_my_last_seen()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Anmeldung erforderlich';
  end if;

  if not exists (select 1 from public.profiles where id = v_user_id) then
    raise exception 'Profil nicht gefunden';
  end if;

  update public.profiles
  set last_seen_at = now()
  where id = v_user_id
    and (last_seen_at is null or last_seen_at < now() - interval '30 seconds');
end;
$$;

revoke all on function public.touch_my_last_seen() from public, anon;
grant execute on function public.touch_my_last_seen() to authenticated;

drop function if exists public.get_my_friends();

create function public.get_my_friends()
returns table (id uuid, username text, bio text, avatar_url text, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p.id, p.username, coalesce(p.bio, ''), p.avatar_url, p.last_seen_at
  from public.friend_requests f
  join public.profiles p on p.id = case when f.requester_id = auth.uid() then f.recipient_id else f.requester_id end
  where auth.uid() is not null
    and f.status = 'accepted'
    and (f.requester_id = auth.uid() or f.recipient_id = auth.uid())
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = auth.uid())
    )
  order by p.username;
$$;

revoke all on function public.get_my_friends() from public, anon;
grant execute on function public.get_my_friends() to authenticated;

notify pgrst, 'reload schema';
