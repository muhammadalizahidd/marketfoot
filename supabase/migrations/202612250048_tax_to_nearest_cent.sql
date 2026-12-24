-- The transfer tax is rounded to the nearest cent (25 Dec 2026). 32 active players have a value with cents: their tax was not a
-- whole number of cents, so they could not be bought.
--  * transfer_tax rounds to the cent. Nothing changes for a value in whole euros.
--  * commit_mercado_run takes the whole-percent rate the order was placed at and applies it to the final price, rounded once.
--    It used to refuse the whole run when a tax was not an exact cent.
-- Bodies start from 202612010037 and 202612240047; only the tax lines differ. No row is changed.

create or replace function public.transfer_tax(p_value numeric, p_in_window boolean, p_matchday integer default 1)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare v_mode text := case when p_in_window then 'mercado' else 'direct' end; v_rate numeric;
begin
  if p_matchday is null or p_matchday < 1 then raise exception 'INVALID_MATCHDAY'; end if;
  for i in 0..2 loop
    v_rate := public.rule_num('transfers.tax.' || v_mode || '.' || i || '.rate');
    exit when p_matchday <= public.rule_num('transfers.tax.' || v_mode || '.' || i || '.throughMatchday');
  end loop;
  return round(p_value * round(v_rate * 100) / 100, 2);
end; $$;
revoke all on function public.transfer_tax(numeric, boolean, integer) from public;
grant execute on function public.transfer_tax(numeric, boolean, integer) to service_role;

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
    v_tax:=round(v_bought*round(v_order.submitted_tax*100/v_order.submitted_bought_value)/100,2);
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
