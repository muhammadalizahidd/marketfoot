-- docs/RULES_IN_EXAMPLES_PLAN.md (client, "Rules in examples", 16 Dec 2026).
--
--  * Mercato: a player's value takes the full change ((purchases - sales) x 20 k€); buyers pay and sellers receive the previous
--    value plus transfers.mercadoSharePct (50 %) of that change. Until now the value itself moved by 50 % and was also the price.
--  * commit_mercado_run recounts purchases and sales and refuses a review that differs (STALE_REVIEW), so a site still
--    running the old rule cannot execute a Mercato. The prices and the tax are stored on each execution.
--  * The 19 players of a new squad are marked as initial (their sale counts for 0). The old trigger marked them only when the
--    manager had no finances row yet, which has never been the case since finances are created at sign-up.
--  * An order book is accepted at >= 0, or when it makes a negative budget go up.
--  * An order that the rest of the book needs (budget or club limit) cannot be deleted.
--  * No Mercato commission by default (the setting stays in Barèmes).
-- Row changes: squad_members.is_initial is filled in for players their manager never bought. No value or budget moves.
-- Function bodies start from their latest definitions (202612010037, 202612110044), checked equal to the live ones on 24 Dec.

create or replace function public.rule_default(p_path text)
returns numeric language sql immutable set search_path = '' as $$
  select case p_path
    when 'market.valueFloor' then 500000
    when 'market.directDemandReal' then 10000
    when 'budget.initial' then 100000000
    when 'transfers.fixedMercadoCommission' then 0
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

-- ── Initial squads ────────────────────────────────────────────────────────────────────────────────
drop trigger if exists squad_member_origin on public.squad_members;
drop function if exists public.mark_initial_member();

update public.squad_members sm set is_initial = true
from (
  select s.id, coalesce((select max(l.created_at) from public.financial_ledger l where l.idempotency_key = 'initial-squad:' || s.id), '-infinity'::timestamptz) created_at
  from public.squads s
) squad
where squad.id = sm.squad_id and not sm.is_initial
  and not exists (select 1 from public.direct_transfers t where t.squad_id = sm.squad_id and t.bought_player_id = sm.player_id and t.status = 'completed' and t.created_at >= squad.created_at)
  and not exists (select 1 from public.mercado_orders o where o.squad_id = sm.squad_id and o.bought_player_id = sm.player_id and o.status = 'executed' and o.created_at >= squad.created_at);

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
  insert into public.squad_members (squad_id, player_id, acquired_value, is_initial) select v_squad, id, marketfoot_value, true from public.players where id in (select (x ->> 'playerId')::uuid from jsonb_array_elements(p_members) x);
  update public.gamer_finances set budget = budget - v_cost, updated_at = timezone('utc', now()) where gamer_id = p_gamer_id;
  insert into public.financial_ledger (gamer_id, event_type, budget_delta, locked_account_delta, idempotency_key, metadata)
  values (p_gamer_id, 'initial_squad', -v_cost, 0, 'initial-squad:' || v_squad, jsonb_build_object('squadId', v_squad));
  return v_squad;
end;
$$;
revoke all on function public.create_initial_squad(uuid, text, jsonb, numeric) from public;
grant execute on function public.create_initial_squad(uuid, text, jsonb, numeric) to service_role;

-- ── Mercato order: the whole book must stay >= 0, or make a negative budget go up ─────────────────
create or replace function public.submit_mercado_order(p_gamer uuid,p_day uuid,p_sold uuid,p_bought uuid,p_sold_value numeric,p_bought_value numeric,p_tax numeric,p_commission numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_squad uuid; v_budget numeric; v_after numeric; v_id uuid; v_number integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_day::text,42));
  select id into v_squad from public.squads where gamer_id=p_gamer for update;
  perform public.assert_transfer_allowed(v_squad,p_day,p_sold,p_bought,'mercado');
  perform 1 from public.players where id in(p_sold,p_bought) order by id for share;
  if not exists(select 1 from public.players where id=p_sold and marketfoot_value=p_sold_value) or not exists(select 1 from public.players where id=p_bought and marketfoot_value=p_bought_value) then raise exception 'STALE_ORDER'; end if;
  select number into v_number from public.matchdays where id=p_day;
  if p_tax is distinct from public.transfer_tax(p_bought_value,true,v_number) or p_commission is distinct from public.rule_num('transfers.fixedMercadoCommission') then raise exception 'STALE_ORDER'; end if;
  select budget into v_budget from public.gamer_finances where gamer_id=p_gamer for update;
  select v_budget+coalesce(sum(submitted_sold_value-submitted_bought_value-submitted_tax-fixed_commission),0)+p_sold_value-p_bought_value-p_tax-p_commission into v_after
    from public.mercado_orders where squad_id=v_squad and matchday_id=p_day and status='pending';
  if v_after<0 and (v_budget>=0 or v_after<=v_budget) then raise exception 'MERCADO_BUDGET'; end if;
  insert into public.mercado_orders(squad_id,matchday_id,sold_player_id,bought_player_id,submitted_sold_value,submitted_bought_value,submitted_tax,fixed_commission) values(v_squad,p_day,p_sold,p_bought,p_sold_value,p_bought_value,p_tax,p_commission) returning id into v_id;
  return v_id;
end; $$;
revoke all on function public.submit_mercado_order(uuid,uuid,uuid,uuid,numeric,numeric,numeric,numeric) from public;
grant execute on function public.submit_mercado_order(uuid,uuid,uuid,uuid,numeric,numeric,numeric,numeric) to service_role;

-- ── Deleting an order: refused when the remaining orders depend on it ─────────────────────────────
create or replace function public.cancel_mercado_order(p_order uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_squad uuid; v_day uuid; v_order public.mercado_orders%rowtype; v_budget numeric; v_after numeric; v_club uuid;
begin
  select matchday_id into v_day from public.mercado_orders where id=p_order;
  perform pg_advisory_xact_lock(hashtextextended(v_day::text,42));
  select id into v_squad from public.squads where gamer_id=auth.uid() for update;
  select o.* into v_order from public.mercado_orders o where o.id=p_order and o.squad_id=v_squad and o.status='pending'
    and exists(select 1 from public.matchdays m where m.id=o.matchday_id and m.status='mercado' and m.mercato_stage='open' and (m.mercato_closes_at is null or now()<m.mercato_closes_at));
  if v_order.id is null then raise exception 'ORDER_NOT_CANCELLABLE'; end if;
  -- Only an order that brings money in can leave the others unpaid; one that costs money can always go.
  if v_order.submitted_sold_value-v_order.submitted_bought_value-v_order.submitted_tax-v_order.fixed_commission>0
    and exists(select 1 from public.mercado_orders where squad_id=v_squad and matchday_id=v_day and status='pending' and id<>p_order) then
    select budget into v_budget from public.gamer_finances where gamer_id=auth.uid() for update;
    select v_budget+sum(submitted_sold_value-submitted_bought_value-submitted_tax-fixed_commission) into v_after
      from public.mercado_orders where squad_id=v_squad and matchday_id=v_day and status='pending' and id<>p_order;
    if v_after<0 and (v_budget>=0 or v_after<=v_budget) then raise exception 'ORDER_FUNDS_OTHERS'; end if;
  end if;
  -- The sold player comes back: refused when another order brings his club above the limit with him.
  select club_id into v_club from public.players where id=v_order.sold_player_id;
  if exists(select 1 from public.mercado_orders o join public.players p on p.id=o.bought_player_id where o.squad_id=v_squad and o.matchday_id=v_day and o.status='pending' and o.id<>p_order and p.club_id=v_club)
    and (select count(*) from (
      select sm.player_id from public.squad_members sm where sm.squad_id=v_squad and not exists(select 1 from public.mercado_orders o where o.squad_id=v_squad and o.matchday_id=v_day and o.status='pending' and o.id<>p_order and o.sold_player_id=sm.player_id)
      union all select o.bought_player_id from public.mercado_orders o where o.squad_id=v_squad and o.matchday_id=v_day and o.status='pending' and o.id<>p_order
    ) projected join public.players p on p.id=projected.player_id where p.club_id=v_club)>4 then raise exception 'ORDER_KEEPS_CLUB_LIMIT'; end if;
  update public.mercado_orders set status='cancelled',updated_at=now() where id=p_order;
end; $$;
revoke all on function public.cancel_mercado_order(uuid) from public;
grant execute on function public.cancel_mercado_order(uuid) to authenticated;

-- ── Mercato execution: value 100 %, price 50 % of the change ──────────────────────────────────────
alter table public.mercado_order_executions add column if not exists sold_price numeric(14,2), add column if not exists bought_price numeric(14,2), add column if not exists tax numeric(14,2);

create or replace function public.commit_mercado_run(p_actor_id uuid,p_matchday_id uuid,p_orders jsonb,p_value_changes jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_run uuid; v_order record; v_member public.squad_members%rowtype; v_change record; v_review jsonb; v_after numeric; v_sold numeric; v_bought numeric; v_delta numeric; v_tax numeric;
  v_floor numeric; v_buy numeric; v_sale numeric; v_share numeric; v_prices jsonb := '{}'::jsonb; v_players integer := 0;
begin
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'ADMIN_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_matchday_id::text,42));
  if not exists(select 1 from public.matchdays where id=p_matchday_id and status='mercado') then raise exception 'MATCHDAY_NOT_MERCADO'; end if;
  if exists(select 1 from public.mercado_runs where matchday_id=p_matchday_id and status='completed') then select id into v_run from public.mercado_runs where matchday_id=p_matchday_id; return v_run; end if;
  if (select count(*) from public.mercado_orders where matchday_id=p_matchday_id and status='pending')<>jsonb_array_length(p_orders) or exists(select 1 from public.mercado_orders o where o.matchday_id=p_matchday_id and o.status='pending' and not exists(select 1 from jsonb_array_elements(p_orders) x where (x->>'orderId')::uuid=o.id)) then raise exception 'STALE_REVIEW'; end if;
  perform 1 from public.squads where id in(select squad_id from public.mercado_orders where matchday_id=p_matchday_id and status='pending') order by id for update;
  perform 1 from public.players where id in(select unnest(array[sold_player_id,bought_player_id]) from public.mercado_orders where matchday_id=p_matchday_id and status='pending') order by id for update;
  v_floor:=public.rule_num('market.valueFloor'); v_buy:=public.rule_num('transfers.impactBuy'); v_sale:=public.rule_num('transfers.impactSale'); v_share:=public.rule_num('transfers.mercadoSharePct');
  insert into public.mercado_runs(matchday_id,status) values(p_matchday_id,'running') returning id into v_run;
  -- Every purchase counts; a sale counts unless the player belongs to the seller's initial squad.
  for v_change in
    select p.id player_id, p.marketfoot_value before_value, sum(moves.buy)*v_buy-sum(moves.sale)*v_sale delta
    from (
      select o.bought_player_id player_id, 1 buy, 0 sale from public.mercado_orders o where o.matchday_id=p_matchday_id and o.status='pending'
      union all
      select o.sold_player_id, 0, case when sm.is_initial then 0 else 1 end from public.mercado_orders o left join public.squad_members sm on sm.squad_id=o.squad_id and sm.player_id=o.sold_player_id where o.matchday_id=p_matchday_id and o.status='pending'
    ) moves join public.players p on p.id=moves.player_id
    group by p.id, p.marketfoot_value order by p.id
  loop
    select x into v_review from jsonb_array_elements(p_value_changes) x where (x->>'playerId')::uuid=v_change.player_id;
    if v_review is null or (v_review->>'delta')::numeric is distinct from v_change.delta then raise exception 'STALE_REVIEW'; end if;
    if (v_review->>'beforeValue')::numeric is distinct from v_change.before_value then raise exception 'STALE_PLAYER_VALUE'; end if;
    v_after:=greatest(least(v_floor,v_change.before_value),v_change.before_value+v_change.delta);
    v_prices:=v_prices||jsonb_build_object(v_change.player_id::text,v_change.before_value+round((v_after-v_change.before_value)*v_share/100));
    v_players:=v_players+1;
    update public.players set marketfoot_value=v_after,updated_at=now() where id=v_change.player_id;
    insert into public.player_value_history(player_id,matchday_id,value_kind,previous_value,next_value,reason) values(v_change.player_id,p_matchday_id,'marketfoot_value',v_change.before_value,v_after,'mercado_demand');
  end loop;
  if v_players<>jsonb_array_length(p_value_changes) then raise exception 'STALE_REVIEW'; end if;
  for v_order in select o.*,s.gamer_id from public.mercado_orders o join public.squads s on s.id=o.squad_id where o.matchday_id=p_matchday_id and o.status='pending' order by o.created_at,o.id loop
    select * into v_member from public.squad_members where squad_id=v_order.squad_id and player_id=v_order.sold_player_id;
    if v_member.player_id is null then raise exception 'SOLD_PLAYER_NOT_OWNED'; end if;
    v_sold:=(v_prices->>v_order.sold_player_id::text)::numeric;
    v_bought:=(v_prices->>v_order.bought_player_id::text)::numeric;
    v_tax:=v_bought*v_order.submitted_tax/nullif(v_order.submitted_bought_value,0);
    if v_tax<>trunc(v_tax,2) then raise exception 'ROUNDING_POLICY_REQUIRED'; end if;
    v_delta:=v_sold-v_bought-v_tax-v_order.fixed_commission;
    delete from public.squad_members where squad_id=v_order.squad_id and player_id=v_order.sold_player_id;
    insert into public.squad_members(squad_id,player_id,acquired_value,is_starter,is_captain,is_initial) values(v_order.squad_id,v_order.bought_player_id,v_bought,v_member.is_starter,false,false);
    update public.gamer_finances set budget=budget+v_delta,updated_at=now() where gamer_id=v_order.gamer_id;
    update public.mercado_orders set status='executed',updated_at=now() where id=v_order.id;
    insert into public.mercado_order_executions(run_id,order_id,outcome,budget_delta,before_member,sold_price,bought_price,tax) values(v_run,v_order.id,'executed',v_delta,to_jsonb(v_member),v_sold,v_bought,v_tax);
    insert into public.financial_ledger(gamer_id,matchday_id,event_type,budget_delta,locked_account_delta,idempotency_key,metadata) values(v_order.gamer_id,p_matchday_id,'mercado_execution',v_delta,0,'mercado:'||v_run||':'||v_order.id,jsonb_build_object('orderId',v_order.id,'soldValue',v_sold,'boughtValue',v_bought,'tax',v_tax));
  end loop;
  update public.mercado_runs set status='completed',executed_by=p_actor_id,executed_at=now() where id=v_run;
  insert into public.admin_audit_log(actor_id,action,entity_type,entity_id,after_state) values(p_actor_id,'mercado.commit','mercado_run',v_run,jsonb_build_object('orders',jsonb_array_length(p_orders)));
  return v_run;
end; $$;
revoke all on function public.commit_mercado_run(uuid,uuid,jsonb,jsonb) from public;
grant execute on function public.commit_mercado_run(uuid,uuid,jsonb,jsonb) to service_role;
