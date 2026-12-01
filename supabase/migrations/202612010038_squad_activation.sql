-- A3 (PRD §6.2): a squad built while the matchday is frozen plays only from the next matchday.
-- 1. create_initial_squad records the first matchday NUMBER (in the current season) the squad can play:
--    one more than the highest matchday already frozen (a fixture inside its 2-hour freeze) or in Mercato,
--    closed or settled. The number is stored even when that matchday row does not exist yet: matchdays are
--    created on demand from the admin Saisie screen, so during the freeze of matchday N the row N+1 is often
--    missing. activation_matchday_id is still filled when the row exists (unchanged meaning, kept for reads).
-- 2. public.squad_plays_matchday(squad, matchday) is the single hold-back test (number first, id as fallback).
-- 3. admin_transition_matchday skips held-back squads when it freezes a matchday into snapshots. No snapshot
--    means no primes, no bonus and no prediction pay-out for that matchday.
-- 4. update_squad_lineup still saves the lineup of a held-back squad (it carries to its first matchday) but no
--    longer records a captain_assignments row for a matchday the squad does not play, so the 6-per-season
--    captain limit is not consumed for nothing.
-- Squads with neither an activation number nor an activation matchday (built before this rule) stay active.
-- Signatures and grants are unchanged; bodies start from the latest definitions
-- (create_initial_squad: 202611080026_manager_reset.sql, admin_transition_matchday:
-- 202609190007_settlement_execution_engine.sql, update_squad_lineup: 202609200010_squad_integrity_and_predictions.sql).

alter table public.squads add column if not exists activation_season_id uuid references public.seasons(id);
alter table public.squads add column if not exists activation_matchday_number integer;

create or replace function public.create_initial_squad(
  p_gamer_id uuid,
  p_name text,
  p_members jsonb,
  p_budget numeric
)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  v_squad uuid;
  v_cost numeric;
  v_active uuid;
  v_available_budget numeric;
  v_season uuid;
  v_from_number integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_gamer_id::text, 0));
  if exists (select 1 from public.squads s where s.gamer_id = p_gamer_id and exists (select 1 from public.squad_members sm where sm.squad_id = s.id)) then
    raise exception 'SQUAD_ALREADY_EXISTS';
  end if;
  if jsonb_array_length(p_members) <> 19 then
    raise exception 'INVALID_SQUAD_SIZE';
  end if;
  if (select count(*) from public.players where is_active and id in (select (x ->> 'playerId')::uuid from jsonb_array_elements(p_members) x)) <> 19 then
    raise exception 'INVALID_PLAYERS';
  end if;
  if exists (select 1 from public.players where id in (select (x ->> 'playerId')::uuid from jsonb_array_elements(p_members) x) group by club_id having count(*) > 4) then
    raise exception 'CLUB_LIMIT';
  end if;
  if exists (select 1 from (values ('GK', 3), ('DF', 6), ('MF', 5), ('FW', 5)) expected(pos, n) where (select count(*) from public.players p where p.position::text = expected.pos and p.id in (select (x ->> 'playerId')::uuid from jsonb_array_elements(p_members) x)) <> expected.n) then
    raise exception 'INVALID_POSITIONS';
  end if;

  perform public.provision_initial_finance(p_gamer_id);
  select budget into v_available_budget from public.gamer_finances where gamer_id = p_gamer_id for update;
  if v_available_budget is null then
    raise exception 'INITIAL_BUDGET_UNAVAILABLE';
  end if;
  if abs(v_available_budget - p_budget) > 0.01 then
    raise exception 'INITIAL_BUDGET_MISMATCH';
  end if;

  select sum(marketfoot_value) into v_cost from public.players where id in (select (x ->> 'playerId')::uuid from jsonb_array_elements(p_members) x);
  if v_cost > v_available_budget then
    raise exception 'INSUFFICIENT_BUDGET';
  end if;
  -- First matchday number a new squad can still take part in: after every matchday of the current season that is
  -- frozen (a fixture within 2 hours of kick-off) or already in Mercato / closed / settled.
  select s.id into v_season from public.seasons s where s.is_current order by s.starts_on desc limit 1;
  if v_season is not null then
    select coalesce(max(p.number), 0) + 1 into v_from_number
    from public.matchdays p
    where p.season_id = v_season
      and (p.status in ('mercado', 'closed', 'settled')
           or exists (select 1 from public.matches f where f.matchday_id = p.id and f.kickoff_at - interval '2 hours' <= now()));
    -- That matchday's row, when it already exists (draft or open).
    select m.id into v_active
    from public.matchdays m
    where m.season_id = v_season and m.number >= v_from_number and m.status in ('draft', 'open')
    order by m.number
    limit 1;
  end if;

  select id into v_squad from public.squads where gamer_id = p_gamer_id;
  if v_squad is null then
    insert into public.squads (gamer_id, name, activation_matchday_id, activation_season_id, activation_matchday_number)
    values (p_gamer_id, p_name, v_active, v_season, v_from_number) returning id into v_squad;
  else
    update public.squads set name = p_name, activation_matchday_id = v_active, activation_season_id = v_season,
      activation_matchday_number = v_from_number, updated_at = now() where id = v_squad;
  end if;
  insert into public.squad_members (squad_id, player_id, acquired_value) select v_squad, id, marketfoot_value from public.players where id in (select (x ->> 'playerId')::uuid from jsonb_array_elements(p_members) x);
  update public.gamer_finances set budget = budget - v_cost, updated_at = timezone('utc', now()) where gamer_id = p_gamer_id;
  insert into public.financial_ledger (gamer_id, event_type, budget_delta, locked_account_delta, idempotency_key, metadata)
  values (p_gamer_id, 'initial_squad', -v_cost, 0, 'initial-squad:' || v_squad, jsonb_build_object('squadId', v_squad));
  return v_squad;
end;
$$;
revoke all on function public.create_initial_squad(uuid, text, jsonb, numeric) from public;
grant execute on function public.create_initial_squad(uuid, text, jsonb, numeric) to service_role;

-- True when the squad takes part in the matchday (is not held back by PRD §6.2).
create or replace function public.squad_plays_matchday(p_squad_id uuid, p_matchday_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1
    from public.squads s
    join public.matchdays fm on fm.id = p_matchday_id
    left join public.matchdays am on am.id = s.activation_matchday_id
    where s.id = p_squad_id
      and ((s.activation_matchday_number is not null and s.activation_season_id = fm.season_id and s.activation_matchday_number > fm.number)
           or (s.activation_matchday_number is null and am.season_id = fm.season_id and am.number > fm.number))
  );
$$;
revoke all on function public.squad_plays_matchday(uuid, uuid) from public;
grant execute on function public.squad_plays_matchday(uuid, uuid) to service_role;

create or replace function public.admin_transition_matchday(p_actor_id uuid, p_matchday_id uuid, p_next_status public.matchday_status)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_current public.matchday_status;
begin
  if not exists (select 1 from public.profiles where id = p_actor_id and role = 'admin') then raise exception 'ADMIN_REQUIRED'; end if;
  select to_jsonb(m), m.status into v_before, v_current from public.matchdays m where m.id = p_matchday_id;
  if v_current is null then raise exception 'MATCHDAY_NOT_FOUND'; end if;
  if not ((v_current = 'draft' and p_next_status = 'open') or (v_current = 'open' and p_next_status = 'mercado') or (v_current = 'mercado' and p_next_status = 'closed')) then raise exception 'INVALID_LIFECYCLE_TRANSITION'; end if;
  if p_next_status = 'closed' then
    insert into public.matchday_squad_snapshots (matchday_id, squad_id, gamer_id, player_id, club_id, position, acquired_value, marketfoot_value, real_value, is_starter, is_captain)
    select p_matchday_id, sm.squad_id, s.gamer_id, sm.player_id, p.club_id, p.position, sm.acquired_value, p.marketfoot_value, p.real_value, sm.is_starter, sm.is_captain
    from public.squad_members sm join public.squads s on s.id = sm.squad_id join public.players p on p.id = sm.player_id
    -- PRD §6.2: a squad built during a freeze is held back until its activation matchday.
    where public.squad_plays_matchday(s.id, p_matchday_id)
    on conflict (matchday_id, squad_id, player_id) do nothing;
  end if;
  update public.matchdays set status = p_next_status where id = p_matchday_id;
  insert into public.admin_audit_log(actor_id, action, entity_type, entity_id, before_state, after_state) values (p_actor_id, 'matchday.transition', 'matchday', p_matchday_id, v_before, (select to_jsonb(m) from public.matchdays m where m.id = p_matchday_id));
end; $$;
revoke all on function public.admin_transition_matchday(uuid, uuid, public.matchday_status) from public;
grant execute on function public.admin_transition_matchday(uuid, uuid, public.matchday_status) to service_role;

create or replace function public.update_squad_lineup(p_gamer_id uuid,p_starter_ids uuid[],p_captain_id uuid,p_matchday_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_squad uuid; v_season uuid;
begin
  select id into v_squad from public.squads where gamer_id=p_gamer_id for update;
  if v_squad is null then raise exception 'SQUAD_NOT_FOUND'; end if;
  select season_id into v_season from public.matchdays where id=p_matchday_id and status in('open','mercado') for share;
  if v_season is null then raise exception 'MATCHDAY_NOT_OPEN'; end if;
  if cardinality(p_starter_ids)<>11 or not p_captain_id=any(p_starter_ids) then raise exception 'INVALID_LINEUP'; end if;
  if (select count(*) from public.squad_members where squad_id=v_squad and player_id=any(p_starter_ids))<>11 then raise exception 'INVALID_MEMBERS'; end if;
  if exists(select 1 from (values('GK',1),('DF',4),('MF',3),('FW',3)) expected(pos,n) where (select count(*) from public.players p where p.id=any(p_starter_ids) and p.position::text=expected.pos)<>expected.n) then raise exception 'FORMATION_REQUIRED'; end if;
  if exists(select 1 from public.squad_members sm join public.players p on p.id=sm.player_id join public.matches m on p.club_id in(m.home_club_id,m.away_club_id) where sm.squad_id=v_squad and m.matchday_id=p_matchday_id and m.kickoff_at-interval '2 hours'<=now() and (sm.is_starter is distinct from (sm.player_id=any(p_starter_ids)) or sm.is_captain is distinct from (sm.player_id=p_captain_id))) then raise exception 'TEAM_FROZEN'; end if;
  if (select count(*) from public.captain_assignments a join public.matchdays m on m.id=a.matchday_id where a.squad_id=v_squad and a.player_id=p_captain_id and m.season_id=v_season and m.id<>p_matchday_id)>=6 then raise exception 'CAPTAIN_LIMIT'; end if;
  update public.squad_members set is_starter=player_id=any(p_starter_ids),is_captain=player_id=p_captain_id where squad_id=v_squad;
  -- PRD §6.2: a held-back squad does not play this matchday, so its captaincy does not count toward the season limit.
  if public.squad_plays_matchday(v_squad, p_matchday_id) then
    insert into public.captain_assignments(squad_id,matchday_id,player_id) values(v_squad,p_matchday_id,p_captain_id) on conflict(squad_id,matchday_id) do update set player_id=excluded.player_id;
  else
    delete from public.captain_assignments where squad_id=v_squad and matchday_id=p_matchday_id;
  end if;
end; $$;
revoke all on function public.update_squad_lineup(uuid,uuid[],uuid,uuid) from public;
grant execute on function public.update_squad_lineup(uuid,uuid[],uuid,uuid) to service_role;
