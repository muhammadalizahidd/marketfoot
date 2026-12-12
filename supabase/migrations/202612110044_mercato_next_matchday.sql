-- docs/MERCATO_CYCLE_PLAN.md M1 + M8 (client, 11 Dec): the Mercato is the window BEFORE a matchday, after the previous one is settled.
--
--   J1:    draft -> open -> closed -> settled
--   J_N+1: draft -> mercado -> open -> closed -> settled      (mercado = 24 h order book, open = free transfers + progressive freeze)
--
--  * open -> closed takes the squad snapshot used by the settlement (it used to be taken at mercado -> closed, i.e. AFTER the
--    Mercato orders had executed, so players bought in the Mercato earned primes for a match played before they were bought).
--  * Mercato orders and the free transfers that follow share one matchday_id, so the quota of 4 "between two matchdays" is shared,
--    and the freeze check looks at the NEXT matchday's kickoffs (orders used to fail TEAM_FROZEN on the matchday just played).
--  * Closing the window only stops orders (mercato_stage); the site freeze (site_state) is no longer part of the Mercato.
--  * The window times (mercato_opens_at / mercato_closes_at / thaw_at) now sit on the matchday the Mercato precedes; the closing
--    time is enforced for orders and cancellations.
--  * mercato_mode (auto / manual, null = season default in Barèmes schedule.mode) drives the scheduler (/api/cron/mercato-tick).
-- Existing rows keep their statuses; no matchday is in the Mercato on the hosted project (checked 11 Dec).

alter table public.matchdays add column if not exists mercato_mode text check (mercato_mode in ('auto', 'manual'));

create or replace function public.admin_transition_matchday(p_actor_id uuid, p_matchday_id uuid, p_next_status public.matchday_status)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_current public.matchday_status; v_season uuid; v_number integer; v_previous public.matchday_status;
begin
  if not exists (select 1 from public.profiles where id = p_actor_id and role = 'admin') then raise exception 'ADMIN_REQUIRED'; end if;
  select to_jsonb(m), m.status, m.season_id, m.number into v_before, v_current, v_season, v_number from public.matchdays m where m.id = p_matchday_id for update;
  if v_current is null then raise exception 'MATCHDAY_NOT_FOUND'; end if;
  if not ((v_current = 'draft' and p_next_status in ('open', 'mercado')) or (v_current = 'mercado' and p_next_status = 'open') or (v_current = 'open' and p_next_status = 'closed')) then
    raise exception 'INVALID_LIFECYCLE_TRANSITION';
  end if;
  if v_current = 'draft' then
    -- One live matchday at a time: free transfers and orders always target a single matchday.
    if exists (select 1 from public.matchdays where season_id = v_season and id <> p_matchday_id and status in ('open', 'mercado')) then raise exception 'ANOTHER_MATCHDAY_LIVE'; end if;
    if p_next_status = 'mercado' then
      -- PRD §7.1 / §7.5: the Mercato opens once the previous matchday's primes and values are published.
      select status into v_previous from public.matchdays where season_id = v_season and number < v_number order by number desc limit 1;
      if v_previous is null then raise exception 'NO_PREVIOUS_MATCHDAY'; end if;
      if v_previous <> 'settled' then raise exception 'PREVIOUS_NOT_SETTLED'; end if;
    end if;
  end if;
  if p_next_status = 'closed' then
    if exists (select 1 from public.matches where matchday_id = p_matchday_id and not is_postponed and kickoff_at > now()) then raise exception 'MATCHES_NOT_STARTED'; end if;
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

-- Leaving the Mercato for the free-transfer phase needs every order executed (was: leaving it for "closed").
create or replace function public.prevent_closing_unexecuted_mercado()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'mercado' and new.status <> 'mercado' and exists (select 1 from public.mercado_orders where matchday_id = new.id and status = 'pending') then raise exception 'MERCADO_ORDERS_MUST_BE_EXECUTED'; end if;
  return new;
end; $$;

create or replace function public.sync_mercato_stage() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'mercado' and old.status <> 'mercado' then
    new.mercato_stage := 'open';
    -- An early manual opening is stamped with the real time; the planned closing time is kept, or set 24 h later (PRD §9.1).
    if new.mercato_opens_at is null or new.mercato_opens_at > now() then new.mercato_opens_at := now(); end if;
    if new.mercato_closes_at is null or new.mercato_closes_at <= new.mercato_opens_at then new.mercato_closes_at := new.mercato_opens_at + interval '24 hours'; end if;
  end if;
  if old.status = 'mercado' and new.status <> 'mercado' then new.mercato_stage := 'thawed'; if new.thaw_at is null or new.thaw_at > now() then new.thaw_at := now(); end if; end if;
  return new;
end; $$;

-- Orders only while the window is open and before its closing time.
create or replace function public.lock_mercado_day() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.matchday_id::text, 42));
  if tg_op = 'INSERT' and exists (select 1 from public.mercado_runs where matchday_id = new.matchday_id and status <> 'pending') then raise exception 'MERCADO_ALREADY_EXECUTED'; end if;
  if tg_op = 'INSERT' and not exists (select 1 from public.matchdays where id = new.matchday_id and mercato_stage = 'open') then raise exception 'MERCADO_NOT_OPEN'; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.matchdays where id = new.matchday_id and mercato_closes_at is not null and now() >= mercato_closes_at) then raise exception 'MERCADO_CLOSED'; end if;
  return new;
end; $$;

create or replace function public.cancel_mercado_order(p_order uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_squad uuid; v_day uuid;
begin
  select matchday_id into v_day from public.mercado_orders where id=p_order;
  perform pg_advisory_xact_lock(hashtextextended(v_day::text,42));
  select id into v_squad from public.squads where gamer_id=auth.uid() for update;
  update public.mercado_orders o set status='cancelled',updated_at=now() where o.id=p_order and o.squad_id=v_squad and o.status='pending'
    and exists(select 1 from public.matchdays m where m.id=o.matchday_id and m.status='mercado' and m.mercato_stage='open' and (m.mercato_closes_at is null or now()<m.mercato_closes_at));
  if not found then raise exception 'ORDER_NOT_CANCELLABLE'; end if;
end; $$;
revoke all on function public.cancel_mercado_order(uuid) from public;
grant execute on function public.cancel_mercado_order(uuid) to authenticated;

-- Squad activation (latest: 202612010038_squad_activation.sql): a matchday in its Mercato has not been played yet, so a squad
-- built during the Mercato plays it.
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
  -- frozen (a fixture within 2 hours of kick-off) or already closed / settled (the Mercato is now the window BEFORE a matchday).
  select s.id into v_season from public.seasons s where s.is_current order by s.starts_on desc limit 1;
  if v_season is not null then
    select coalesce(max(p.number), 0) + 1 into v_from_number
    from public.matchdays p
    where p.season_id = v_season
      and (p.status in ('closed', 'settled')
           or exists (select 1 from public.matches f where f.matchday_id = p.id and f.kickoff_at - interval '2 hours' <= now()));
    -- That matchday's row, when it already exists (draft or open).
    select m.id into v_active
    from public.matchdays m
    where m.season_id = v_season and m.number >= v_from_number and m.status in ('draft', 'mercado', 'open')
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

-- Scheduler heartbeat (M8): last tick and what it is waiting for, shown on /admin/mercato.
alter table public.site_state add column if not exists scheduler_tick_at timestamptz;
alter table public.site_state add column if not exists scheduler_note text;
