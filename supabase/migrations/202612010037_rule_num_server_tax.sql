-- A4 + A7 (docs/PRD_COMPLETION_PLAN.md): the database stops trusting the app's tax and commission, and the values that
-- were hard-coded in SQL now follow the active Barèmes (public.rules_settings).
--
--  * public.rule_default(path) / public.rule_num(path): one numeric Barèmes value, read from the active rules_settings and
--    falling back to the code default (src/rules/settings.ts defaultRulesSettings). Defaults equal today's literals, so
--    nothing changes while no Barèmes version stores the key.
--  * public.transfer_tax(value, in_window, matchday): mirrors src/rules/transfers.ts (8/7/6 % in the Mercato window,
--    10/9/8 % outside, bands by matchday number, rate rounded to a whole percent).
--  * complete_direct_transfer / submit_mercado_order recompute the tax (and the Mercato commission) and raise
--    STALE_TRANSFER / STALE_ORDER when the client value differs. Signatures are unchanged.
--  * New keys: market.valueFloor (500 000) and market.directDemandReal (10 000). The MarketFoot-value demand effect of a
--    free transfer is transfers.impactBuy / transfers.impactSale (20 000, the Figma "Impacts" card), which already drives
--    the Mercato step (impact × mercadoSharePct); it is now read here instead of the 20 000 literal.
--  * The starting budget of new and reset managers is the flat budget.initial (client, 29 Nov: 100 M€) instead of the
--    PRD §5.1 formula. Existing gamer_finances rows are not changed (no data migration).
--  * A trigger replaces the fixed 500 000 column check with market.valueFloor; direct_transfers.applied_effects records
--    the value effects of a free transfer so an admin cancel reverses exactly what was applied.
-- Every function below starts from its latest definition (noted per function) and only swaps literals / adds checks.

-- ── Barèmes reader ────────────────────────────────────────────────────────────────────────────────
create or replace function public.rule_default(p_path text)
returns numeric language sql immutable set search_path = '' as $$
  select case p_path
    when 'market.valueFloor' then 500000
    when 'market.directDemandReal' then 10000
    when 'budget.initial' then 100000000
    when 'transfers.fixedMercadoCommission' then 100000
    when 'transfers.impactBuy' then 20000
    when 'transfers.impactSale' then 20000
    when 'transfers.mercadoSharePct' then 50
    when 'transfers.tax.mercado.0.throughMatchday' then 17
    when 'transfers.tax.mercado.0.rate' then 0.08
    when 'transfers.tax.mercado.1.throughMatchday' then 26
    when 'transfers.tax.mercado.1.rate' then 0.07
    when 'transfers.tax.mercado.2.throughMatchday' then 34
    when 'transfers.tax.mercado.2.rate' then 0.06
    when 'transfers.tax.direct.0.throughMatchday' then 17
    when 'transfers.tax.direct.0.rate' then 0.1
    when 'transfers.tax.direct.1.throughMatchday' then 26
    when 'transfers.tax.direct.1.rate' then 0.09
    when 'transfers.tax.direct.2.throughMatchday' then 34
    when 'transfers.tax.direct.2.rate' then 0.08
  end;
$$;

create or replace function public.rule_num(p_path text)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare v_value jsonb; v_default numeric;
begin
  select s.settings #> string_to_array(p_path, '.') into v_value from public.rules_settings s where s.is_active;
  if v_value is not null and jsonb_typeof(v_value) = 'number' then return (v_value #>> '{}')::numeric; end if;
  v_default := public.rule_default(p_path);
  if v_default is null then raise exception 'UNKNOWN_RULE %', p_path; end if;
  return v_default;
end; $$;

-- Mirrors getTransferTaxRate + moneyRatio: first band whose throughMatchday covers the matchday (else the last band),
-- rate rounded to a whole percent, tax = value × percent / 100 (exact; no rounding of money).
create or replace function public.transfer_tax(p_value numeric, p_in_window boolean, p_matchday integer default 1)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare v_mode text := case when p_in_window then 'mercado' else 'direct' end; v_rate numeric;
begin
  if p_matchday is null or p_matchday < 1 then raise exception 'INVALID_MATCHDAY'; end if;
  for i in 0..2 loop
    v_rate := public.rule_num('transfers.tax.' || v_mode || '.' || i || '.rate');
    exit when p_matchday <= public.rule_num('transfers.tax.' || v_mode || '.' || i || '.throughMatchday');
  end loop;
  return p_value * round(v_rate * 100) / 100;
end; $$;

revoke all on function public.rule_num(text), public.transfer_tax(numeric, boolean, integer) from public;
grant execute on function public.rule_default(text), public.rule_num(text), public.transfer_tax(numeric, boolean, integer) to service_role;

-- The value floor is a Barèmes value now, so the fixed ">= 500 000" column check cannot stay (an admin may lower the floor).
-- A trigger keeps a database-level floor instead: a new player, or a MarketFoot value that goes down, must stay at or above
-- market.valueFloor. A value already below a raised floor may still rise. Schema change only; no row is modified.
alter table public.players drop constraint if exists players_marketfoot_value_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'players_marketfoot_value_nonnegative' and conrelid = 'public.players'::regclass) then
    alter table public.players add constraint players_marketfoot_value_nonnegative check (marketfoot_value >= 0);
  end if;
end $$;

create or replace function public.enforce_player_value_floor()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.marketfoot_value < old.marketfoot_value) and new.marketfoot_value < public.rule_num('market.valueFloor') then
    raise exception 'VALUE_BELOW_FLOOR';
  end if;
  return new;
end; $$;
revoke all on function public.enforce_player_value_floor() from public;
drop trigger if exists players_value_floor on public.players;
create trigger players_value_floor before insert or update of marketfoot_value on public.players
  for each row execute function public.enforce_player_value_floor();

-- The value effects a free transfer actually applied (after the floor), so an admin cancel reverses exactly those amounts
-- even if the Barèmes changed in between. Older rows have none and are reversed with the amounts in force before A7.
alter table public.direct_transfers add column if not exists applied_effects jsonb;

-- ── Free transfer (latest: 202611080025_admin_operations.sql) ─────────────────────────────────────
create or replace function public.complete_direct_transfer(p_gamer_id uuid,p_matchday_id uuid,p_sold_player_id uuid,p_bought_player_id uuid,p_sold_value numeric,p_bought_value numeric,p_tax numeric,p_resulting_budget numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_squad uuid; v_id uuid; v_budget numeric; v_sold public.players%rowtype; v_bought public.players%rowtype; v_member public.squad_members%rowtype; v_next numeric;
  v_number integer; v_tax numeric; v_floor numeric; v_buy numeric; v_sale numeric; v_real numeric; v_effects jsonb;
begin
  select id into v_squad from public.squads where gamer_id=p_gamer_id for update;
  perform public.assert_transfer_allowed(v_squad,p_matchday_id,p_sold_player_id,p_bought_player_id,'open');
  perform 1 from public.players where id in(p_sold_player_id,p_bought_player_id) order by id for update;
  select * into v_sold from public.players where id=p_sold_player_id;
  select * into v_bought from public.players where id=p_bought_player_id;
  select number into v_number from public.matchdays where id=p_matchday_id;
  v_tax:=public.transfer_tax(v_bought.marketfoot_value,false,v_number);
  select budget into v_budget from public.gamer_finances where gamer_id=p_gamer_id for update;
  v_next:=v_budget+v_sold.marketfoot_value-v_bought.marketfoot_value-v_tax;
  if p_tax is distinct from v_tax or v_sold.marketfoot_value<>p_sold_value or v_bought.marketfoot_value<>p_bought_value or v_next<>p_resulting_budget then raise exception 'STALE_TRANSFER'; end if;
  if v_next<0 and (v_budget>=0 or v_next<=v_budget) then raise exception 'INSUFFICIENT_BUDGET'; end if;
  v_floor:=public.rule_num('market.valueFloor'); v_buy:=public.rule_num('transfers.impactBuy'); v_sale:=public.rule_num('transfers.impactSale'); v_real:=public.rule_num('market.directDemandReal');
  select * into v_member from public.squad_members where squad_id=v_squad and player_id=p_sold_player_id;
  -- Amounts actually applied (the sale is capped by the floor and by a zero real value); stored for an exact reversal.
  v_effects:=jsonb_build_object('boughtValue',v_buy,'boughtReal',v_real,
    'soldValue',case when v_member.is_initial then 0 else v_sold.marketfoot_value-greatest(v_floor,v_sold.marketfoot_value-v_sale) end,
    'soldReal',case when v_member.is_initial then 0 else v_sold.real_value-greatest(0,v_sold.real_value-v_real) end);
  delete from public.squad_members where squad_id=v_squad and player_id=p_sold_player_id;
  insert into public.squad_members(squad_id,player_id,acquired_value,is_starter,is_captain,is_initial) values(v_squad,p_bought_player_id,p_bought_value,v_member.is_starter,false,false);
  update public.gamer_finances set budget=v_next,updated_at=now() where gamer_id=p_gamer_id;
  insert into public.direct_transfers(squad_id,matchday_id,sold_player_id,bought_player_id,sold_value,bought_value,tax,before_member,sale_applied,applied_effects) values(v_squad,p_matchday_id,p_sold_player_id,p_bought_player_id,p_sold_value,p_bought_value,v_tax,to_jsonb(v_member),not v_member.is_initial,v_effects) returning id into v_id;
  update public.players set marketfoot_value=marketfoot_value+v_buy,real_value=real_value+v_real where id=p_bought_player_id;
  insert into public.player_value_history(player_id,matchday_id,value_kind,previous_value,next_value,reason) values(p_bought_player_id,p_matchday_id,'marketfoot_value',v_bought.marketfoot_value,v_bought.marketfoot_value+v_buy,'direct_purchase'),(p_bought_player_id,p_matchday_id,'real_value',v_bought.real_value,v_bought.real_value+v_real,'direct_purchase');
  if not v_member.is_initial then
    update public.players set marketfoot_value=greatest(v_floor,marketfoot_value-v_sale),real_value=greatest(0,real_value-v_real) where id=p_sold_player_id;
    insert into public.player_value_history(player_id,matchday_id,value_kind,previous_value,next_value,reason) values(p_sold_player_id,p_matchday_id,'marketfoot_value',v_sold.marketfoot_value,greatest(v_floor,v_sold.marketfoot_value-v_sale),'direct_sale'),(p_sold_player_id,p_matchday_id,'real_value',v_sold.real_value,greatest(0,v_sold.real_value-v_real),'direct_sale');
  end if;
  insert into public.financial_ledger(gamer_id,matchday_id,event_type,budget_delta,locked_account_delta,idempotency_key,metadata) values(p_gamer_id,p_matchday_id,'direct_transfer',v_next-v_budget,0,'direct:'||v_id,jsonb_build_object('transferId',v_id));
  return v_id;
end; $$;
revoke all on function public.complete_direct_transfer(uuid,uuid,uuid,uuid,numeric,numeric,numeric,numeric) from public;
grant execute on function public.complete_direct_transfer(uuid,uuid,uuid,uuid,numeric,numeric,numeric,numeric) to service_role;

-- ── Mercato order (latest: 202609200011_transfer_integrity.sql) ───────────────────────────────────
create or replace function public.submit_mercado_order(p_gamer uuid,p_day uuid,p_sold uuid,p_bought uuid,p_sold_value numeric,p_bought_value numeric,p_tax numeric,p_commission numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_squad uuid; v_budget numeric; v_id uuid; v_number integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_day::text,42));
  select id into v_squad from public.squads where gamer_id=p_gamer for update;
  perform public.assert_transfer_allowed(v_squad,p_day,p_sold,p_bought,'mercado');
  perform 1 from public.players where id in(p_sold,p_bought) order by id for share;
  if not exists(select 1 from public.players where id=p_sold and marketfoot_value=p_sold_value) or not exists(select 1 from public.players where id=p_bought and marketfoot_value=p_bought_value) then raise exception 'STALE_ORDER'; end if;
  select number into v_number from public.matchdays where id=p_day;
  if p_tax is distinct from public.transfer_tax(p_bought_value,true,v_number) or p_commission is distinct from public.rule_num('transfers.fixedMercadoCommission') then raise exception 'STALE_ORDER'; end if;
  select budget into v_budget from public.gamer_finances where gamer_id=p_gamer for update;
  select v_budget+coalesce(sum(submitted_sold_value-submitted_bought_value-submitted_tax-fixed_commission),0) into v_budget from public.mercado_orders where squad_id=v_squad and matchday_id=p_day and status='pending';
  if v_budget+p_sold_value-p_bought_value-p_tax-p_commission<0 then raise exception 'MERCADO_BUDGET'; end if;
  insert into public.mercado_orders(squad_id,matchday_id,sold_player_id,bought_player_id,submitted_sold_value,submitted_bought_value,submitted_tax,fixed_commission) values(v_squad,p_day,p_sold,p_bought,p_sold_value,p_bought_value,p_tax,p_commission) returning id into v_id;
  return v_id;
end; $$;
revoke all on function public.submit_mercado_order(uuid,uuid,uuid,uuid,numeric,numeric,numeric,numeric) from public;
grant execute on function public.submit_mercado_order(uuid,uuid,uuid,uuid,numeric,numeric,numeric,numeric) to service_role;

-- ── Mercato execution: closing-price floor (latest: 202611080025_admin_operations.sql) ────────────
create or replace function public.commit_mercado_run(p_actor_id uuid,p_matchday_id uuid,p_orders jsonb,p_value_changes jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_run uuid; v_order record; v_member public.squad_members%rowtype; v_change jsonb; v_before numeric; v_after numeric; v_sold numeric; v_bought numeric; v_delta numeric; v_tax numeric; v_floor numeric;
begin
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'ADMIN_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_matchday_id::text,42));
  if not exists(select 1 from public.matchdays where id=p_matchday_id and status='mercado') then raise exception 'MATCHDAY_NOT_MERCADO'; end if;
  if exists(select 1 from public.mercado_runs where matchday_id=p_matchday_id and status='completed') then select id into v_run from public.mercado_runs where matchday_id=p_matchday_id; return v_run; end if;
  if (select count(*) from public.mercado_orders where matchday_id=p_matchday_id and status='pending')<>jsonb_array_length(p_orders) or exists(select 1 from public.mercado_orders o where o.matchday_id=p_matchday_id and o.status='pending' and not exists(select 1 from jsonb_array_elements(p_orders) x where (x->>'orderId')::uuid=o.id)) then raise exception 'STALE_REVIEW'; end if;
  perform 1 from public.squads where id in(select squad_id from public.mercado_orders where matchday_id=p_matchday_id and status='pending') order by id for update;
  perform 1 from public.players where id in(select (x->>'playerId')::uuid from jsonb_array_elements(p_value_changes) x) order by id for update;
  v_floor:=public.rule_num('market.valueFloor');
  insert into public.mercado_runs(matchday_id,status) values(p_matchday_id,'running') returning id into v_run;
  for v_change in select * from jsonb_array_elements(p_value_changes) loop
    select marketfoot_value into v_before from public.players where id=(v_change->>'playerId')::uuid;
    if v_before<>(v_change->>'beforeValue')::numeric then raise exception 'STALE_PLAYER_VALUE'; end if;
    v_after:=greatest(v_floor,v_before+(v_change->>'delta')::numeric);
    update public.players set marketfoot_value=v_after,updated_at=now() where id=(v_change->>'playerId')::uuid;
    insert into public.player_value_history(player_id,matchday_id,value_kind,previous_value,next_value,reason) values((v_change->>'playerId')::uuid,p_matchday_id,'marketfoot_value',v_before,v_after,'mercado_demand');
  end loop;
  for v_order in select o.*,s.gamer_id from public.mercado_orders o join public.squads s on s.id=o.squad_id where o.matchday_id=p_matchday_id and o.status='pending' order by o.created_at,o.id loop
    select * into v_member from public.squad_members where squad_id=v_order.squad_id and player_id=v_order.sold_player_id;
    if v_member.player_id is null then raise exception 'SOLD_PLAYER_NOT_OWNED'; end if;
    select marketfoot_value into v_sold from public.players where id=v_order.sold_player_id;
    select marketfoot_value into v_bought from public.players where id=v_order.bought_player_id;
    v_tax:=v_bought*v_order.submitted_tax/nullif(v_order.submitted_bought_value,0);
    if v_tax<>trunc(v_tax,2) then raise exception 'ROUNDING_POLICY_REQUIRED'; end if;
    v_delta:=v_sold-v_bought-v_tax-v_order.fixed_commission;
    delete from public.squad_members where squad_id=v_order.squad_id and player_id=v_order.sold_player_id;
    insert into public.squad_members(squad_id,player_id,acquired_value,is_starter,is_captain,is_initial) values(v_order.squad_id,v_order.bought_player_id,v_bought,v_member.is_starter,false,false);
    update public.gamer_finances set budget=budget+v_delta,updated_at=now() where gamer_id=v_order.gamer_id;
    update public.mercado_orders set status='executed',updated_at=now() where id=v_order.id;
    insert into public.mercado_order_executions(run_id,order_id,outcome,budget_delta,before_member) values(v_run,v_order.id,'executed',v_delta,to_jsonb(v_member));
    insert into public.financial_ledger(gamer_id,matchday_id,event_type,budget_delta,locked_account_delta,idempotency_key,metadata) values(v_order.gamer_id,p_matchday_id,'mercado_execution',v_delta,0,'mercado:'||v_run||':'||v_order.id,jsonb_build_object('orderId',v_order.id,'soldValue',v_sold,'boughtValue',v_bought,'tax',v_tax));
  end loop;
  update public.mercado_runs set status='completed',executed_by=p_actor_id,executed_at=now() where id=v_run;
  insert into public.admin_audit_log(actor_id,action,entity_type,entity_id,after_state) values(p_actor_id,'mercado.commit','mercado_run',v_run,jsonb_build_object('orders',jsonb_array_length(p_orders)));
  return v_run;
end; $$;
revoke all on function public.commit_mercado_run(uuid,uuid,jsonb,jsonb) from public;
grant execute on function public.commit_mercado_run(uuid,uuid,jsonb,jsonb) to service_role;

-- ── Free-transfer cancel (latest: 202611080025_admin_operations.sql) ──────────────────────────────
-- Reverses the amounts recorded in applied_effects; rows written before A7 have none and used the 20 000 / 10 000 literals.
create or replace function public.admin_cancel_direct_transfer(p_actor uuid, p_transfer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_t public.direct_transfers%rowtype; v_gamer uuid; v_bought public.squad_members%rowtype; v_delta numeric; v_budget numeric; v_value public.players%rowtype;
  v_floor numeric; v_buy numeric; v_buy_real numeric; v_sale numeric; v_sale_real numeric;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then raise exception 'ADMIN_REQUIRED'; end if;
  select * into v_t from public.direct_transfers where id = p_transfer for update;
  if v_t.id is null then raise exception 'NOT_FOUND'; end if;
  if v_t.status <> 'completed' then raise exception 'ALREADY_CANCELLED'; end if;
  if exists (select 1 from public.matchdays where id = v_t.matchday_id and status in ('closed', 'settled')) then raise exception 'MATCHDAY_CLOSED'; end if;
  select gamer_id into v_gamer from public.squads where id = v_t.squad_id for update;
  select * into v_bought from public.squad_members where squad_id = v_t.squad_id and player_id = v_t.bought_player_id;
  if v_bought.player_id is null then raise exception 'BOUGHT_PLAYER_NOT_OWNED'; end if;
  if exists (select 1 from public.squad_members where squad_id = v_t.squad_id and player_id = v_t.sold_player_id) then raise exception 'SOLD_PLAYER_ALREADY_OWNED'; end if;
  v_delta := v_t.sold_value - v_t.bought_value - v_t.tax;
  select budget into v_budget from public.gamer_finances where gamer_id = v_gamer for update;
  if v_budget - v_delta < 0 then raise exception 'INSUFFICIENT_BUDGET_TO_REVERSE'; end if;
  v_floor := public.rule_num('market.valueFloor');
  v_buy := coalesce((v_t.applied_effects ->> 'boughtValue')::numeric, 20000);
  v_buy_real := coalesce((v_t.applied_effects ->> 'boughtReal')::numeric, 10000);
  v_sale := coalesce((v_t.applied_effects ->> 'soldValue')::numeric, 20000);
  v_sale_real := coalesce((v_t.applied_effects ->> 'soldReal')::numeric, 10000);
  delete from public.squad_members where squad_id = v_t.squad_id and player_id = v_t.bought_player_id;
  insert into public.squad_members (squad_id, player_id, acquired_value, is_starter, is_captain, is_initial)
    values (v_t.squad_id, v_t.sold_player_id, coalesce((v_t.before_member ->> 'acquired_value')::numeric, v_t.sold_value), v_bought.is_starter, v_bought.is_captain, coalesce((v_t.before_member ->> 'is_initial')::boolean, false));
  update public.gamer_finances set budget = budget - v_delta, updated_at = now() where gamer_id = v_gamer;
  select * into v_value from public.players where id = v_t.bought_player_id for update;
  update public.players set marketfoot_value = greatest(v_floor, marketfoot_value - v_buy), real_value = greatest(0, real_value - v_buy_real) where id = v_t.bought_player_id;
  insert into public.player_value_history (player_id, matchday_id, value_kind, previous_value, next_value, reason) values (v_t.bought_player_id, v_t.matchday_id, 'marketfoot_value', v_value.marketfoot_value, greatest(v_floor, v_value.marketfoot_value - v_buy), 'direct_purchase_reversal');
  if coalesce(v_t.sale_applied, false) then
    select * into v_value from public.players where id = v_t.sold_player_id for update;
    update public.players set marketfoot_value = marketfoot_value + v_sale, real_value = real_value + v_sale_real where id = v_t.sold_player_id;
    insert into public.player_value_history (player_id, matchday_id, value_kind, previous_value, next_value, reason) values (v_t.sold_player_id, v_t.matchday_id, 'marketfoot_value', v_value.marketfoot_value, v_value.marketfoot_value + v_sale, 'direct_sale_reversal');
  end if;
  insert into public.financial_ledger (gamer_id, matchday_id, event_type, budget_delta, locked_account_delta, idempotency_key, metadata)
    values (v_gamer, v_t.matchday_id, 'direct_transfer_reversal', -v_delta, 0, 'direct-reversal:' || v_t.id, jsonb_build_object('transferId', v_t.id));
  update public.direct_transfers set status = 'cancelled' where id = v_t.id;
  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, before_state) values (p_actor, 'transfer.cancel', 'direct_transfer', v_t.id, to_jsonb(v_t));
end; $$;

-- ── Season activation: roster start values respect the floor (latest: 202611080024_seasons_lifecycle_rosters.sql) ──
create or replace function public.admin_activate_season(p_actor uuid, p_season uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_status public.season_status; v_clubs integer; v_roster integer; v_floor numeric;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then raise exception 'ADMIN_REQUIRED'; end if;
  perform pg_advisory_xact_lock(713201);
  select to_jsonb(s), s.status into v_before, v_status from public.seasons s where s.id = p_season for update;
  if v_status is null then raise exception 'NOT_FOUND'; end if;
  if v_status <> 'pending_validation' then raise exception 'INVALID_SEASON_STATE'; end if;
  if exists (select 1 from public.seasons where status = 'active' and id <> p_season) then raise exception 'OTHER_ACTIVE_SEASON'; end if;
  select count(*) into v_clubs from public.season_clubs where season_id = p_season;
  if v_clubs < 2 then raise exception 'SEASON_NEEDS_TEAMS'; end if;
  select count(*) into v_roster from public.season_players where season_id = p_season;
  v_floor := public.rule_num('market.valueFloor');
  if v_roster > 0 then
    update public.players p set club_id = sp.club_id, marketfoot_value = greatest(v_floor, sp.start_value), is_active = true, updated_at = now()
      from public.season_players sp where sp.season_id = p_season and sp.player_id = p.id;
    update public.players p set is_active = false, updated_at = now()
      where p.is_active and not exists (select 1 from public.season_players sp where sp.season_id = p_season and sp.player_id = p.id);
  end if;
  update public.seasons set status = 'active', is_current = true where id = p_season;
  insert into public.admin_audit_log (actor_id, action, entity_type, entity_id, before_state, after_state)
    values (p_actor, 'season.activate', 'season', p_season, v_before, jsonb_build_object('clubs', v_clubs, 'rosterPlayers', v_roster));
end; $$;
revoke all on function public.admin_activate_season(uuid, uuid) from public;
grant execute on function public.admin_activate_season(uuid, uuid) to service_role;

-- ── Starting budget: flat budget.initial (latest: 202611080026_manager_reset.sql / 202611080025_admin_operations.sql) ──
create or replace function public.initial_budget_value() returns numeric language plpgsql stable security definer set search_path = '' as $$
begin
  return round(public.rule_num('budget.initial'), 2);
end; $$;
revoke all on function public.initial_budget_value() from public;
grant execute on function public.initial_budget_value() to service_role;

create or replace function public.provision_initial_finance(p_gamer_id uuid)
returns numeric language plpgsql security definer set search_path = '' as $$
declare v_initial_budget numeric(14,2);
begin
  v_initial_budget := public.initial_budget_value();
  insert into public.gamer_finances (gamer_id, budget, blocked_account) values (p_gamer_id, v_initial_budget, 0) on conflict (gamer_id) do nothing;
  insert into public.financial_ledger (gamer_id, event_type, budget_delta, locked_account_delta, idempotency_key, metadata)
    values (p_gamer_id, 'initial_allocation', v_initial_budget, 0, 'initial-allocation:' || p_gamer_id, jsonb_build_object('rule', 'budget.initial', 'initialBudget', v_initial_budget))
    on conflict (idempotency_key) do nothing;
  return v_initial_budget;
end; $$;
revoke all on function public.provision_initial_finance(uuid) from public;

-- No existing row is re-based: create_initial_squad checks the squad against the budget stored in gamer_finances and
-- onboarding sends that stored amount, so managers provisioned (or reset) with the old formula keep their budget. Moving
-- existing accounts to 100 M€ is a client decision that changes the rankings; it is deliberately not done here.
