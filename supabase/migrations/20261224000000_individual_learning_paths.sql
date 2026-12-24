create table if not exists public.account_learning_paths (
  user_id uuid primary key references auth.users(id) on delete cascade,
  skill_level text not null check (skill_level in ('beginner','advanced_beginner','intermediate','advanced','expert')),
  skill_level_locked_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.account_learning_paths enable row level security;
revoke all on public.account_learning_paths from public, anon, authenticated;
grant select, insert on public.account_learning_paths to authenticated;

drop policy if exists "Users can read their learning path" on public.account_learning_paths;
create policy "Users can read their learning path"
  on public.account_learning_paths for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users can create their learning path" on public.account_learning_paths;
create policy "Users can create their learning path"
  on public.account_learning_paths for insert to authenticated
  with check (user_id = (select auth.uid()));
create table if not exists public.account_learning_path_progress (
  user_id uuid not null references public.account_learning_paths(user_id) on delete cascade,
  skill_level text not null check (skill_level in ('beginner','advanced_beginner','intermediate','advanced','expert')),
  level_id text not null check (level_id ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  attempts integer not null default 0 check (attempts >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, skill_level, level_id)
);

alter table public.account_learning_path_progress enable row level security;
revoke all on public.account_learning_path_progress from public, anon, authenticated;
grant select on public.account_learning_path_progress to authenticated;

drop policy if exists "Users can read their learning path progress" on public.account_learning_path_progress;
create policy "Users can read their learning path progress"
  on public.account_learning_path_progress for select to authenticated
  using (user_id = (select auth.uid()));

create table if not exists public.account_learning_path_attempts (
  user_id uuid not null references public.account_learning_paths(user_id) on delete cascade,
  attempt_id uuid not null,
  skill_level text not null check (skill_level in ('beginner','advanced_beginner','intermediate','advanced','expert')),
  level_id text not null check (level_id ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  completed boolean not null,
  attempted_at timestamptz not null default now(),
  primary key (user_id, attempt_id)
);

alter table public.account_learning_path_attempts enable row level security;
revoke all on public.account_learning_path_attempts from public, anon, authenticated;
grant select on public.account_learning_path_attempts to authenticated;

drop policy if exists "Users can read their learning path attempts" on public.account_learning_path_attempts;
create policy "Users can read their learning path attempts"
  on public.account_learning_path_attempts for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.set_my_learning_path_level(p_skill_level text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_level text;
  v_locked_at timestamptz;
begin
  if v_user_id is null then raise exception 'Anmeldung erforderlich'; end if;
  if p_skill_level is null or p_skill_level not in ('beginner','advanced_beginner','intermediate','advanced','expert') then
    raise exception 'Ungültige Lernstufe';
  end if;

  select skill_level, skill_level_locked_at
  into v_current_level, v_locked_at
  from public.account_learning_paths
  where user_id = v_user_id
  for update;

  if not found then
    insert into public.account_learning_paths(user_id, skill_level)
    values (v_user_id, p_skill_level)
    on conflict (user_id) do nothing;
    select skill_level, skill_level_locked_at
    into v_current_level, v_locked_at
    from public.account_learning_paths
    where user_id = v_user_id
    for update;
  end if;

  if v_locked_at is not null and v_current_level <> p_skill_level then
    raise exception 'Die Lernstufe ist nach dem ersten abgeschlossenen Level festgelegt';
  end if;

  if v_current_level <> p_skill_level then
    update public.account_learning_paths
    set skill_level = p_skill_level, updated_at = now()
    where user_id = v_user_id;
  end if;

  return jsonb_build_object('skillLevel', p_skill_level, 'lockedAt', v_locked_at);
end;
$$;

create or replace function public.record_my_learning_path_attempt(
  p_skill_level text,
  p_level_id text,
  p_completed boolean,
  p_attempt_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_level text;
  v_saved public.account_learning_path_progress%rowtype;
  v_recorded_attempt uuid;
  v_existing_attempt public.account_learning_path_attempts%rowtype;
  v_first_level_id text;
  v_level_ids text[];
  v_level_index integer;
  v_previous_completed_at timestamptz;
begin
  if v_user_id is null then raise exception 'Anmeldung erforderlich'; end if;
  if p_skill_level is null or p_skill_level not in ('beginner','advanced_beginner','intermediate','advanced','expert') then
    raise exception 'Ungültige Lernstufe';
  end if;
  if p_level_id is null or p_level_id !~ '^[a-z0-9][a-z0-9-]{0,99}$' then
    raise exception 'Ungültiges Lernlevel';
  end if;
  if p_completed is null then raise exception 'Ungültiges Lernergebnis'; end if;
  if p_attempt_id is null then raise exception 'Ungültige Versuchs-ID'; end if;

  v_level_ids := case p_skill_level
    when 'beginner' then array[
      'beginner-center','beginner-knight','beginner-opening-idea',
      'beginner-fork','beginner-pin','beginner-hanging-piece',
      'beginner-pawn-endgame','beginner-mating-net','beginner-promotion'
    ]
    when 'advanced_beginner' then array[
      'advanced-beginner-opening-mate','advanced-beginner-fork','advanced-beginner-pin',
      'advanced-beginner-skewer','advanced-beginner-discovered','advanced-beginner-sacrifice',
      'advanced-beginner-pawn-ending','advanced-beginner-passed-pawn','advanced-beginner-promotion'
    ]
    when 'intermediate' then array[
      'intermediate-opening-candidate','intermediate-intermezzo','intermediate-calculation-checkpoint',
      'intermediate-coordination','intermediate-prophylaxis','intermediate-sacrifice',
      'intermediate-pawn-structure','intermediate-advanced-pawn','intermediate-endgame-checkpoint'
    ]
    when 'advanced' then array[
      'advanced-opening-sacrifice','advanced-fork','advanced-pin',
      'advanced-sacrifice','advanced-discovered','advanced-defense',
      'advanced-pawn-endgame','advanced-promotion','advanced-endgame-checkpoint'
    ]
    when 'expert' then array[
      'expert-opening-preparation','expert-fork','expert-pin',
      'expert-sacrifice','expert-passed-pawn','expert-discovered-attack',
      'expert-pawn-endgame','expert-defense','expert-endgame-checkpoint'
    ]
  end;
  v_level_index := array_position(v_level_ids, p_level_id);
  if v_level_index is null then raise exception 'Dieses Level gehört nicht zu deiner Lernstufe'; end if;
  if v_level_index > 1 then
    select completed_at into v_previous_completed_at
    from public.account_learning_path_progress
    where user_id = v_user_id
      and skill_level = p_skill_level
      and level_id = v_level_ids[v_level_index - 1];
    if v_previous_completed_at is null then raise exception 'Schließe zuerst das vorherige Level ab'; end if;
  end if;

  select * into v_existing_attempt
  from public.account_learning_path_attempts
  where user_id = v_user_id and attempt_id = p_attempt_id;
  if found then
    if v_existing_attempt.skill_level <> p_skill_level
      or v_existing_attempt.level_id <> p_level_id
      or v_existing_attempt.completed <> p_completed then
      raise exception 'Diese Versuchs-ID wurde bereits für ein anderes Ergebnis verwendet';
    end if;
    select * into v_saved
    from public.account_learning_path_progress
    where user_id = v_user_id and skill_level = p_skill_level and level_id = p_level_id;
    if not found then raise exception 'Lernfortschritt konnte nicht geladen werden'; end if;
    return jsonb_build_object(
      'levelId', v_saved.level_id,
      'attempts', v_saved.attempts,
      'completedAt', v_saved.completed_at,
      'skillLevelLockedAt', (select skill_level_locked_at from public.account_learning_paths where user_id = v_user_id)
    );
  end if;

  select skill_level into v_current_level
  from public.account_learning_paths
  where user_id = v_user_id
  for update;
  if v_current_level is null then raise exception 'Bitte wähle zuerst deine Lernstufe'; end if;
  if v_current_level <> p_skill_level then raise exception 'Die Lernstufe hat sich geändert. Lade den Lernpfad neu.'; end if;

  insert into public.account_learning_path_attempts(user_id, attempt_id, skill_level, level_id, completed)
  values (v_user_id, p_attempt_id, p_skill_level, p_level_id, p_completed)
  on conflict (user_id, attempt_id) do nothing
  returning attempt_id into v_recorded_attempt;

  if v_recorded_attempt is not null then
    insert into public.account_learning_path_progress as existing(user_id, skill_level, level_id, attempts, completed_at, updated_at)
    values (v_user_id, p_skill_level, p_level_id, 1, case when p_completed then now() else null end, now())
    on conflict (user_id, skill_level, level_id) do update
    set attempts = existing.attempts + 1,
        completed_at = case
          when p_completed then coalesce(existing.completed_at, now())
          else existing.completed_at
        end,
        updated_at = now()
    returning * into v_saved;
  else
    select * into v_existing_attempt
    from public.account_learning_path_attempts
    where user_id = v_user_id and attempt_id = p_attempt_id;
    if not found
      or v_existing_attempt.skill_level <> p_skill_level
      or v_existing_attempt.level_id <> p_level_id
      or v_existing_attempt.completed <> p_completed then
      raise exception 'Diese Versuchs-ID wurde bereits für ein anderes Ergebnis verwendet';
    end if;
    select * into v_saved
    from public.account_learning_path_progress
    where user_id = v_user_id and skill_level = p_skill_level and level_id = p_level_id;
    if not found then raise exception 'Lernfortschritt konnte nicht geladen werden'; end if;
  end if;

  v_first_level_id := case p_skill_level
    when 'beginner' then 'beginner-center'
    when 'advanced_beginner' then 'advanced-beginner-opening-mate'
    when 'intermediate' then 'intermediate-opening-candidate'
    when 'advanced' then 'advanced-opening-sacrifice'
    when 'expert' then 'expert-opening-preparation'
  end;
  if p_completed and p_level_id = v_first_level_id then
    update public.account_learning_paths
    set skill_level_locked_at = coalesce(skill_level_locked_at, now()), updated_at = now()
    where user_id = v_user_id and skill_level = p_skill_level;
  end if;

  return jsonb_build_object(
    'levelId', v_saved.level_id,
    'attempts', v_saved.attempts,
    'completedAt', v_saved.completed_at,
    'skillLevelLockedAt', (select skill_level_locked_at from public.account_learning_paths where user_id = v_user_id)
  );
end;
$$;

revoke all on function public.set_my_learning_path_level(text) from public, anon;
grant execute on function public.set_my_learning_path_level(text) to authenticated;
revoke all on function public.record_my_learning_path_attempt(text, text, boolean, uuid) from public, anon;
grant execute on function public.record_my_learning_path_attempt(text, text, boolean, uuid) to authenticated;
