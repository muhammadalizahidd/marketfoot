-- A3 (PRD §6.2): a squad built while the matchday is frozen plays only from the next open matchday.
-- 1. create_initial_squad picks the first matchday of the current season that is still fully open for new squads
--    (draft or open, no fixture inside its 2-hour freeze, and later than every matchday already frozen, in Mercato,
--    closed or settled). Before, only 'open' matchdays qualified, so a squad built during a freeze usually got a NULL
--    activation and played the frozen matchday.
-- 2. admin_transition_matchday skips, when it freezes a matchday into snapshots, every squad whose activation matchday
--    (same season) comes later. No snapshot means no primes, no bonus and no prediction pay-out for that matchday.
-- A NULL activation (squads built before this rule, or with no later matchday left) keeps the old behaviour: active.
-- Both functions keep their signatures and grants; bodies start from the latest definitions
-- (create_initial_squad: 202611080026_manager_reset.sql, admin_transition_matchday: 202609190007_settlement_execution_engine.sql).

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
  -- First matchday a new squad can still take part in: not frozen (no fixture within 2 hours of kick-off),
  -- not yet in Mercato / closed / settled, and after every matchday that already is.
  select m.id into v_active
  from public.matchdays m join public.seasons s on s.id = m.season_id
  where s.is_current
    and m.status in ('draft', 'open')
    and not exists (select 1 from public.matches f where f.matchday_id = m.id and f.kickoff_at - interval '2 hours' <= now())
    and m.number > coalesce((
      select max(p.number) from public.matchdays p
      where p.season_id = m.season_id
        and (p.status in ('mercado', 'closed', 'settled')
             or exists (select 1 from public.matches f where f.matchday_id = p.id and f.kickoff_at - interval '2 hours' <= now()))
    ), 0)
  order by m.number
  limit 1;

  select id into v_squad from public.squads where gamer_id = p_gamer_id;
  if v_squad is null then
    insert into public.squads (gamer_id, name, activation_matchday_id) values (p_gamer_id, p_name, v_active) returning id into v_squad;
  else
    update public.squads set name = p_name, activation_matchday_id = v_active, updated_at = now() where id = v_squad;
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
    where not exists (
      select 1 from public.matchdays am join public.matchdays fm on fm.id = p_matchday_id
      where am.id = s.activation_matchday_id and am.season_id = fm.season_id and am.number > fm.number
    )
    on conflict (matchday_id, squad_id, player_id) do nothing;
  end if;
  update public.matchdays set status = p_next_status where id = p_matchday_id;
  insert into public.admin_audit_log(actor_id, action, entity_type, entity_id, before_state, after_state) values (p_actor_id, 'matchday.transition', 'matchday', p_matchday_id, v_before, (select to_jsonb(m) from public.matchdays m where m.id = p_matchday_id));
end; $$;
revoke all on function public.admin_transition_matchday(uuid, uuid, public.matchday_status) from public;
grant execute on function public.admin_transition_matchday(uuid, uuid, public.matchday_status) to service_role;
