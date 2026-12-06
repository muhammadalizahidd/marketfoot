-- A5 · Honours are awarded when their period ends, not only at season end (PRD §16.1, Game Rules v2 honours table).
--   * award_matchday_honours(settlement): matchday badges (matchday primes, matchday predictions), run by the settlement commit.
--   * award_period_honours(season, 'first'|'season'): first-half ranking when the last first-half matchday settles,
--     and the season rankings (overall, primes, predictions) at "Terminer la saison".
--   * rollback_matchday_settlement removes the honours rows of that settlement (matchday badges, and the first-half
--     award when the rolled-back matchday was the last first-half one).
--   * Primes honours count starter primes only (A1): bench primes never feed the Primes ranking or its honours.
--   * Points come from the active Barèmes via public.honours_points (falls back to the PRD table).
-- Idempotency: the existing unique key (gamer, season, category, matchday) plus a per-settlement unique key; every
-- insert is "on conflict do nothing", so a category already awarded per matchday / half is never counted twice.
-- Additive. commit_matchday_settlement starts from 202612010036, rollback_matchday_settlement from 202610010019,
-- award_season_honours from 202611060021, read_matchday_cards from 202611280034 (its 'honours' card now reads the
-- stored badges). Signatures unchanged.

-- 1. Columns: which settlement produced the honour, and which period it closes.
alter table public.gamer_honours add column if not exists settlement_id uuid references public.matchday_settlements(id) on delete cascade;
alter table public.gamer_honours add column if not exists period text;
update public.gamer_honours set period = case when matchday_id is not null then 'matchday' when category = 'first_half' then 'first' else 'season' end where period is null;
-- Legacy matchday badges (written by the old season-end award) point at the completed settlement of their matchday.
update public.gamer_honours h set settlement_id = (
  select s.id from public.matchday_settlements s where s.matchday_id = h.matchday_id and s.status = 'completed' order by s.completed_at desc limit 1)
where h.matchday_id is not null and h.settlement_id is null;
alter table public.gamer_honours alter column period set default 'season';
alter table public.gamer_honours alter column period set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'gamer_honours_period_check') then
    alter table public.gamer_honours add constraint gamer_honours_period_check check (period in ('matchday', 'first', 'season'));
  end if;
end $$;
create unique index if not exists gamer_honours_settlement_unique on public.gamer_honours (settlement_id, gamer_id, category) where settlement_id is not null;
create index if not exists gamer_honours_settlement_idx on public.gamer_honours (settlement_id) where settlement_id is not null;

-- 2. Last matchday of the first half (PRD §2: 34 matchdays, first half = MD1..MD17; same bound as ranking_core).
create or replace function public.first_half_last_day()
returns integer language sql immutable as $$ select 17 $$;

-- 3. Matchday badges of one completed settlement.
create or replace function public.award_matchday_honours(p_settlement uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_day uuid; v_season uuid; v_status public.settlement_status; v_count integer := 0; v_n integer;
begin
  select s.matchday_id, d.season_id, s.status into v_day, v_season, v_status
  from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id where s.id = p_settlement;
  if v_status is distinct from 'completed' then return 0; end if;

  -- Matchday primes: starter primes of this settlement only (bench primes carry no money and no honours).
  insert into public.gamer_honours (gamer_id, season_id, category, rank, points, matchday_id, settlement_id, period)
  select x.gamer_id, v_season, 'matchday_primes', x.rk, public.honours_points('matchday_primes', x.rk), v_day, p_settlement, 'matchday'
  from (select e.gamer_id, rank() over (order by sum(e.gamer_effect) desc)::integer rk
        from public.settlement_player_effects e join public.matchday_squad_snapshots sn on sn.id = e.snapshot_id
        where e.settlement_id = p_settlement and e.reversed_at is null and sn.is_starter
        group by e.gamer_id) x
  where public.honours_points('matchday_primes', x.rk) > 0
  on conflict do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- Matchday predictions: the best predictor(s) of the matchday (ties share the badge), when they earned something.
  insert into public.gamer_honours (gamer_id, season_id, category, rank, points, matchday_id, settlement_id, period)
  select z.gamer_id, v_season, 'matchday_predictions', 1, public.honours_points('matchday_predictions', 1), v_day, p_settlement, 'matchday'
  from (select r.gamer_id, r.earnings, rank() over (order by r.earnings desc) rk
        from public.prediction_results r where r.settlement_id = p_settlement and r.reversed_at is null) z
  where z.rk = 1 and z.earnings > 0 and public.honours_points('matchday_predictions', 1) > 0
  on conflict do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;
  return v_count;
end $$;

-- 4. Period honours: 'first' (first-half general ranking) or 'season' (overall, primes, predictions).
create or replace function public.award_period_honours(p_season uuid, p_period text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_settlement uuid; v_count integer := 0; v_n integer;
begin
  if p_period is null or p_period not in ('first', 'season') then raise exception 'INVALID_PERIOD'; end if;

  if p_period = 'first' then
    select s.id into v_settlement from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id
    where d.season_id = p_season and d.number <= public.first_half_last_day() and s.status = 'completed'
    order by d.number desc, s.completed_at desc limit 1;
    if v_settlement is null then return 0; end if;
    insert into public.gamer_honours (gamer_id, season_id, category, rank, points, settlement_id, period)
    select r.gamer_id, p_season, 'first_half', r.general_rank, public.honours_points('first_half', r.general_rank), v_settlement, 'first'
    from public.ranking_snapshots r where r.settlement_id = v_settlement and public.honours_points('first_half', r.general_rank) > 0
    on conflict do nothing;
    get diagnostics v_count = row_count;
    return v_count;
  end if;

  select s.id into v_settlement from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id
  where d.season_id = p_season and s.status = 'completed' order by d.number desc, s.completed_at desc limit 1;
  if v_settlement is null then return 0; end if;

  -- Overall: final general ranking (last completed settlement of the season).
  insert into public.gamer_honours (gamer_id, season_id, category, rank, points, period)
  select r.gamer_id, p_season, 'overall', r.general_rank, public.honours_points('overall', r.general_rank), 'season'
  from public.ranking_snapshots r where r.settlement_id = v_settlement and public.honours_points('overall', r.general_rank) > 0
  on conflict do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- Primes: season total of starter primes (bench rows excluded, reversed settlements excluded).
  insert into public.gamer_honours (gamer_id, season_id, category, rank, points, period)
  select x.gamer_id, p_season, 'primes', x.rk, public.honours_points('primes', x.rk), 'season'
  from (select e.gamer_id, rank() over (order by sum(e.gamer_effect) desc)::integer rk
        from public.settlement_player_effects e
        join public.matchday_squad_snapshots sn on sn.id = e.snapshot_id
        join public.matchday_settlements s on s.id = e.settlement_id
        join public.matchdays d on d.id = s.matchday_id
        where d.season_id = p_season and s.status = 'completed' and e.reversed_at is null and sn.is_starter
        group by e.gamer_id) x
  where public.honours_points('primes', x.rk) > 0
  on conflict do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- Predictions: season total of prediction earnings.
  insert into public.gamer_honours (gamer_id, season_id, category, rank, points, period)
  select y.gamer_id, p_season, 'predictions', y.rk, public.honours_points('predictions', y.rk), 'season'
  from (select r.gamer_id, rank() over (order by sum(r.earnings) desc)::integer rk
        from public.prediction_results r
        join public.matchday_settlements s on s.id = r.settlement_id
        join public.matchdays d on d.id = s.matchday_id
        where d.season_id = p_season and s.status = 'completed' and r.reversed_at is null
        group by r.gamer_id) y
  where public.honours_points('predictions', y.rk) > 0
  on conflict do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;
  return v_count;
end $$;

-- 5. Season end ("Terminer la saison" via admin_finish_season): season rankings, plus a catch-up of any matchday or
-- first-half honours not yet stored (settlements committed before this migration). Already-awarded categories are
-- kept as they are, never counted twice. Returns the number of 'overall' rows awarded, as the previous definition
-- did (the admin "Points palmarès attribués : N" message keeps its meaning).
create or replace function public.award_season_honours(p_season uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_settlement uuid; v_overall_before integer;
begin
  for v_settlement in select s.id from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id
                      where d.season_id = p_season and s.status = 'completed' order by d.number loop
    perform public.award_matchday_honours(v_settlement);
  end loop;
  perform public.award_period_honours(p_season, 'first');
  select count(*) into v_overall_before from public.gamer_honours where season_id = p_season and category = 'overall';
  perform public.award_period_honours(p_season, 'season');
  return (select count(*) from public.gamer_honours where season_id = p_season and category = 'overall') - v_overall_before;
end $$;

-- 6. Settlement commit: unchanged from 202612010036 except the honours awarded at the end.
create or replace function public.commit_matchday_settlement(p_actor_id uuid,p_settlement_id uuid,p_effects jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_settlement public.matchday_settlements%rowtype; x jsonb; v_before numeric; g record; v_starter boolean; v_day record;
begin
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'ADMIN_REQUIRED'; end if;
  perform pg_advisory_xact_lock(713200);
  select * into v_settlement from public.matchday_settlements where id=p_settlement_id for update;
  if v_settlement.status='completed' then return; end if;
  if v_settlement.status is distinct from 'pending' then raise exception 'SETTLEMENT_NOT_PENDING'; end if;
  if not exists(select 1 from public.matchdays where id=v_settlement.matchday_id and status='closed') then raise exception 'MATCHDAY_NOT_CLOSED'; end if;
  if jsonb_typeof(p_effects->'effects') is distinct from 'array' or jsonb_typeof(p_effects->'playerValues') is distinct from 'array' then raise exception 'INVALID_PAYLOAD'; end if;
  if p_effects ? 'predictions' and jsonb_typeof(p_effects->'predictions') is distinct from 'array' then raise exception 'INVALID_PAYLOAD'; end if;
  if exists(select 1 from jsonb_array_elements(p_effects->'effects') e where not exists(select 1 from public.matchday_squad_snapshots s where s.id=(e->>'snapshotId')::uuid and s.matchday_id=v_settlement.matchday_id and s.player_id=(e->>'playerId')::uuid and s.gamer_id=(e->>'gamerId')::uuid)) then raise exception 'INVALID_SNAPSHOT'; end if;
  if exists(select 1 from jsonb_array_elements(coalesce(p_effects->'predictions','[]'::jsonb)) e where not exists(select 1 from public.matchday_squad_snapshots s where s.matchday_id=v_settlement.matchday_id and s.gamer_id=(e->>'gamerId')::uuid)) then raise exception 'INVALID_PREDICTION_GAMER'; end if;
  if exists(select 1 from jsonb_array_elements(p_effects->'playerValues') v group by v->>'playerId' having count(*)>1) then raise exception 'DUPLICATE_PLAYER_VALUE'; end if;
  update public.matchday_settlements set status='running',started_at=now(),committed_inputs=p_effects where id=p_settlement_id;
  for x in select * from jsonb_array_elements(p_effects->'effects') loop
    select s.is_starter into v_starter from public.matchday_squad_snapshots s where s.id=(x->>'snapshotId')::uuid;
    if v_starter then
      if (x->>'budgetDelta')::numeric+(x->>'lockedAccountDelta')::numeric<>(x->>'gamerEffect')::numeric then raise exception 'UNBALANCED_EFFECT'; end if;
    else
      -- Bench prime: tallied in gamer_effect, never credited to the Budget or the blocked account.
      if coalesce((x->>'budgetDelta')::numeric,0)<>0 or coalesce((x->>'lockedAccountDelta')::numeric,0)<>0 then raise exception 'BENCH_EFFECT_MOVES_MONEY'; end if;
    end if;
    insert into public.settlement_player_effects(settlement_id,snapshot_id,player_id,gamer_id,normal_effect,captain_adjustment,gamer_effect,calculation) values(p_settlement_id,(x->>'snapshotId')::uuid,(x->>'playerId')::uuid,(x->>'gamerId')::uuid,(x->>'normalEffect')::numeric,(x->>'captainAdjustment')::numeric,(x->>'gamerEffect')::numeric,x->'calculation');
  end loop;
  for x in select * from jsonb_array_elements(p_effects->'playerValues') order by value->>'playerId' loop
    select real_value into v_before from public.players where id=(x->>'playerId')::uuid for update;
    update public.players set real_value=greatest(0,v_before+(x->>'normalEffect')::numeric),updated_at=now() where id=(x->>'playerId')::uuid;
    insert into public.player_value_history(player_id,matchday_id,settlement_id,value_kind,previous_value,next_value,reason) values((x->>'playerId')::uuid,v_settlement.matchday_id,p_settlement_id,'real_value',v_before,greatest(0,v_before+(x->>'normalEffect')::numeric),'matchday_settlement');
  end loop;
  -- Gamer-level money: starter rows only (bench rows were checked to carry 0 above; the join makes it explicit).
  for g in select (e->>'gamerId')::uuid id,coalesce(sum((e->>'budgetDelta')::numeric) filter (where s.is_starter),0) budget,coalesce(sum((e->>'lockedAccountDelta')::numeric) filter (where s.is_starter),0) locked
           from jsonb_array_elements(p_effects->'effects') e join public.matchday_squad_snapshots s on s.id=(e->>'snapshotId')::uuid
           group by e->>'gamerId' order by e->>'gamerId' loop
    update public.gamer_finances set budget=budget+g.budget,blocked_account=blocked_account+g.locked,updated_at=now() where gamer_id=g.id;
    if not found then raise exception 'FINANCES_NOT_FOUND'; end if;
    insert into public.settlement_gamer_effects(settlement_id,gamer_id,gross_effect,budget_delta,locked_account_delta) values(p_settlement_id,g.id,g.budget+g.locked,g.budget,g.locked);
    insert into public.financial_ledger(gamer_id,matchday_id,settlement_id,event_type,budget_delta,locked_account_delta,idempotency_key) values(g.id,v_settlement.matchday_id,p_settlement_id,'matchday_settlement',g.budget,g.locked,'settlement:'||p_settlement_id||':'||g.id);
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p_effects->'predictions','[]'::jsonb)) order by value->>'gamerId' loop
    if (x->>'budgetDelta')::numeric+(x->>'lockedAccountDelta')::numeric<>(x->>'earnings')::numeric then raise exception 'UNBALANCED_PREDICTION'; end if;
    insert into public.prediction_results(settlement_id,matchday_id,gamer_id,eligible_matches,correct_predictions,result_pct,average_pct,x,raw_g,earnings,budget_delta,locked_account_delta)
    values(p_settlement_id,v_settlement.matchday_id,(x->>'gamerId')::uuid,(x->>'eligible')::integer,(x->>'correct')::integer,(x->>'resultPct')::numeric,(x->>'averagePct')::numeric,(x->>'x')::numeric,(x->>'rawG')::numeric,(x->>'earnings')::numeric,(x->>'budgetDelta')::numeric,(x->>'lockedAccountDelta')::numeric);
    update public.gamer_finances set budget=budget+(x->>'budgetDelta')::numeric,blocked_account=blocked_account+(x->>'lockedAccountDelta')::numeric,updated_at=now() where gamer_id=(x->>'gamerId')::uuid;
    if not found then raise exception 'FINANCES_NOT_FOUND'; end if;
    insert into public.financial_ledger(gamer_id,matchday_id,settlement_id,event_type,budget_delta,locked_account_delta,idempotency_key,metadata) values((x->>'gamerId')::uuid,v_settlement.matchday_id,p_settlement_id,'prediction_earnings',(x->>'budgetDelta')::numeric,(x->>'lockedAccountDelta')::numeric,'prediction:'||p_settlement_id||':'||(x->>'gamerId'),jsonb_build_object('correct',(x->>'correct')::integer,'eligible',(x->>'eligible')::integer,'resultPct',(x->>'resultPct')::numeric,'averagePct',(x->>'averagePct')::numeric));
  end loop;
  insert into public.ranking_snapshots(settlement_id,matchday_id,gamer_id,total_wealth,squad_value,budget,locked_account,general_rank,earnings_rank)
  select p_settlement_id,v_settlement.matchday_id,f.gamer_id,f.budget+f.blocked_account+coalesce(sv.value,0),coalesce(sv.value,0),f.budget,f.blocked_account,row_number() over(order by f.budget+f.blocked_account+coalesce(sv.value,0) desc,f.gamer_id),row_number() over(order by coalesce(e.value,0) desc,f.gamer_id)
  from public.gamer_finances f left join lateral(select sum(p.marketfoot_value) value from public.squads s join public.squad_members sm on sm.squad_id=s.id join public.players p on p.id=sm.player_id where s.gamer_id=f.gamer_id) sv on true left join lateral(select sum(gross_effect) value from public.settlement_gamer_effects where gamer_id=f.gamer_id and reversed_at is null) e on true;
  update public.matchday_settlements set status='completed',completed_at=now(),ledger_checkpoint=(select coalesce(max(ledger_position),0) from public.financial_ledger) where id=p_settlement_id;
  update public.matchdays set status='settled' where id=v_settlement.matchday_id;
  -- A5: matchday badges now, and the first-half ranking when the last first-half matchday settles.
  perform public.award_matchday_honours(p_settlement_id);
  select d.season_id, d.number into v_day from public.matchdays d where d.id=v_settlement.matchday_id;
  if v_day.number=public.first_half_last_day() then perform public.award_period_honours(v_day.season_id,'first'); end if;
  insert into public.admin_audit_log(actor_id,action,entity_type,entity_id,after_state) values(p_actor_id,'settlement.commit','settlement',p_settlement_id,jsonb_build_object('effects',jsonb_array_length(p_effects->'effects'),'predictions',jsonb_array_length(coalesce(p_effects->'predictions','[]'::jsonb))));
end; $$;

-- 7. Rollback: unchanged from 202610010019 except that the honours of the settlement are removed.
create or replace function public.rollback_matchday_settlement(p_actor_id uuid, p_settlement_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_settlement public.matchday_settlements%rowtype; v_history record; v_ledger record; v_honours integer;
begin
  if not exists (select 1 from public.profiles where id = p_actor_id and role = 'admin') then raise exception 'ADMIN_REQUIRED'; end if;
  select * into v_settlement from public.matchday_settlements where id = p_settlement_id for update;
  if v_settlement.status <> 'completed' then raise exception 'SETTLEMENT_NOT_COMPLETED'; end if;
  if exists (select 1 from public.settlement_reversals where settlement_id = p_settlement_id) then raise exception 'SETTLEMENT_ALREADY_REVERTED'; end if;
  for v_ledger in select * from public.financial_ledger where settlement_id = p_settlement_id and event_type in ('matchday_settlement','prediction_earnings') loop
    update public.gamer_finances set budget = budget - v_ledger.budget_delta, blocked_account = blocked_account - v_ledger.locked_account_delta, updated_at = timezone('utc', now()) where gamer_id = v_ledger.gamer_id;
    insert into public.financial_ledger (gamer_id, matchday_id, settlement_id, event_type, budget_delta, locked_account_delta, idempotency_key, metadata) values (v_ledger.gamer_id, v_ledger.matchday_id, p_settlement_id, 'settlement_reversal', -v_ledger.budget_delta, -v_ledger.locked_account_delta, case when v_ledger.event_type = 'prediction_earnings' then 'reversal-prediction:' else 'reversal:' end || p_settlement_id::text || ':' || v_ledger.gamer_id::text, jsonb_build_object('reason', p_reason, 'reversedEvent', v_ledger.event_type));
  end loop;
  for v_history in select distinct on (player_id) * from public.player_value_history where settlement_id = p_settlement_id and value_kind = 'real_value' order by player_id, created_at desc loop
    update public.players set real_value = v_history.previous_value, updated_at = timezone('utc', now()) where id = v_history.player_id;
    insert into public.player_value_history (player_id, matchday_id, settlement_id, value_kind, previous_value, next_value, reason) values (v_history.player_id, v_history.matchday_id, p_settlement_id, 'real_value', v_history.next_value, v_history.previous_value, 'settlement_reversal');
  end loop;
  update public.settlement_player_effects set reversed_at = timezone('utc', now()) where settlement_id = p_settlement_id;
  update public.settlement_gamer_effects set reversed_at = timezone('utc', now()) where settlement_id = p_settlement_id;
  update public.prediction_results set reversed_at = timezone('utc', now()) where settlement_id = p_settlement_id;
  -- A5: matchday badges of this settlement, and the first-half award when it came from this settlement.
  delete from public.gamer_honours where settlement_id = p_settlement_id;
  get diagnostics v_honours = row_count;
  insert into public.settlement_reversals (settlement_id, actor_id, reason) values (p_settlement_id, p_actor_id, p_reason);
  update public.matchday_settlements set status = 'reverted' where id = p_settlement_id;
  update public.matchdays set status = 'closed' where id = v_settlement.matchday_id;
  insert into public.admin_audit_log(actor_id, action, entity_type, entity_id, after_state) values (p_actor_id, 'settlement.rollback', 'settlement', p_settlement_id, jsonb_build_object('reason', p_reason, 'honoursRemoved', v_honours));
end; $$;

-- 8. Catch-up for seasons still running: settlements committed before this migration get their matchday badges now
-- (and the first-half award if that half is already settled), so the stored rows are complete. Finished seasons
-- (they already hold 'overall' honours) keep the rows the old season-end award wrote.
do $$
declare v_settlement uuid; v_season uuid;
begin
  for v_settlement, v_season in
    select s.id, d.season_id from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id
    where s.status = 'completed'
      and not exists (select 1 from public.gamer_honours h where h.season_id = d.season_id and h.category = 'overall')
    order by d.season_id, d.number
  loop
    perform public.award_matchday_honours(v_settlement);
  end loop;
  for v_season in
    select distinct d.season_id from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id
    where s.status = 'completed' and d.number = public.first_half_last_day()
      and not exists (select 1 from public.gamer_honours h where h.season_id = d.season_id and h.category = 'overall')
  loop
    perform public.award_period_honours(v_season, 'first');
  end loop;
end $$;

-- 9. Matchday cards (latest definition 202611280034): the 'honours' card now reads the stored matchday badges of that
-- matchday instead of recomputing them live, so it always matches the Palmarès (same Barèmes points, same starter-only
-- primes ranking, no hardcoded 5 for the best predictor). Everything else is unchanged.
create or replace function public.read_matchday_cards(p_season uuid, p_day integer, p_gamer uuid)
returns table(metric text, value numeric, rank bigint, tied boolean, total bigint, bonus_id text)
language sql stable security definer set search_path = '' as $$
with day as (
  select d.id from public.matchdays d where d.season_id = p_season and d.number = p_day
), settlement as (
  select s.id from public.matchday_settlements s where s.matchday_id = (select id from day) and s.status = 'completed'
  order by s.completed_at desc limit 1
), gamers as (
  select r.gamer_id from public.ranking_snapshots r where r.settlement_id = (select id from settlement)
), result as (
  select e.gamer_id, sum(e.gross_effect) v from public.settlement_gamer_effects e
  where e.settlement_id = (select id from settlement) and e.reversed_at is null group by e.gamer_id
), bench as (
  select e.gamer_id, sum(e.gamer_effect) v from public.settlement_player_effects e
  join public.matchday_squad_snapshots sn on sn.id = e.snapshot_id
  where e.settlement_id = (select id from settlement) and e.reversed_at is null and not sn.is_starter group by e.gamer_id
), bonus as (
  select sq.gamer_id, coalesce(b.bonus_amount, 0) v, b.bonus_id from public.bonus_plays b join public.squads sq on sq.id = b.squad_id
  where b.matchday_id = (select id from day)
), preds as (
  select r.gamer_id, sum(r.earnings) v from public.prediction_results r
  where r.matchday_id = (select id from day) and r.reversed_at is null group by r.gamer_id
), transfers as (
  select sq.gamer_id, count(*)::numeric v from public.direct_transfers t join public.squads sq on sq.id = t.squad_id
  where t.matchday_id = (select id from day) and t.status = 'completed' group by sq.gamer_id
  union all
  select l.gamer_id, count(*)::numeric from public.financial_ledger l
  where l.matchday_id = (select id from day) and l.event_type = 'mercado_execution' and l.metadata ? 'soldValue' group by l.gamer_id
), transfers_sum as (
  select gamer_id, sum(v) v from transfers group by gamer_id
), stored_honours as (
  select h.gamer_id, sum(h.points)::numeric v from public.gamer_honours h
  where h.matchday_id = (select id from day) and h.period = 'matchday' group by h.gamer_id
), base as (
  select g.gamer_id,
    coalesce(re.v, 0) result, coalesce(be.v, 0) bench, coalesce(bo.v, 0) bonus, bo.bonus_id,
    coalesce(pr.v, 0) predictions, coalesce(tr.v, 0) transfers, coalesce(ho.v, 0) honours
  from gamers g
  left join result re on re.gamer_id = g.gamer_id
  left join bench be on be.gamer_id = g.gamer_id
  left join bonus bo on bo.gamer_id = g.gamer_id
  left join preds pr on pr.gamer_id = g.gamer_id
  left join transfers_sum tr on tr.gamer_id = g.gamer_id
  left join stored_honours ho on ho.gamer_id = g.gamer_id
), long as (
  select gamer_id, 'result' metric, result value, null::text bonus_id from base
  union all select gamer_id, 'bench', bench, null from base
  union all select gamer_id, 'bonus', bonus, bonus_id from base
  union all select gamer_id, 'predictions', predictions, null from base
  union all select gamer_id, 'honours', honours, null from base
  union all select gamer_id, 'transfers', transfers, null from base
), ranked as (
  select l.*, rank() over (partition by l.metric order by l.value desc) rk,
    count(*) over (partition by l.metric, l.value) same, count(*) over (partition by l.metric) n
  from long l
)
select r.metric, r.value, r.rk, r.same > 1, r.n, r.bonus_id
from ranked r
where r.gamer_id = p_gamer and auth.uid() is not null;
$$;
revoke all on function public.read_matchday_cards(uuid, integer, uuid) from public;
grant execute on function public.read_matchday_cards(uuid, integer, uuid) to authenticated;

revoke all on function public.award_matchday_honours(uuid), public.award_period_honours(uuid, text), public.award_season_honours(uuid) from public;
grant execute on function public.award_matchday_honours(uuid), public.award_period_honours(uuid, text), public.award_season_honours(uuid) to service_role;
revoke all on function public.commit_matchday_settlement(uuid,uuid,jsonb), public.rollback_matchday_settlement(uuid,uuid,text) from public;
grant execute on function public.commit_matchday_settlement(uuid,uuid,jsonb), public.rollback_matchday_settlement(uuid,uuid,text) to service_role;
