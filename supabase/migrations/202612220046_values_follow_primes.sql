-- docs/RESULT_CALCULATION_PLAN.md (client, 16 Dec 2026).
--
--  * A settlement adds each player's base prime (no captain share, no bonus) to his MarketFoot value, owned or not,
--    starter or substitute, never below market.valueFloor. The ranking total (19 players + budget) then follows.
--    real_value keeps its own history: the catalogue, player profile and Hall of Fame read primes from it.
--  * The rollback takes back exactly what was applied.
--  * The current general ranking is computed from today's values and budgets, so transfers and the Mercato move it at once.
--    Earlier matchdays, the "Journée" view, honours and previous ranks keep the snapshot stored at settlement.
-- Schema functions only: no row is changed. The J1 correction is scripts/correct-first-settlement.ts.
-- Function bodies start from their latest definitions (202612010041, 202612010039, 202609200016), checked equal to the live ones.

create or replace function public.current_wealth()
returns table(gamer_id uuid, squad_value numeric, budget numeric, locked_account numeric, total_wealth numeric)
language sql stable security definer set search_path = '' as $$
  select f.gamer_id, coalesce(sv.value, 0), f.budget, f.blocked_account, f.budget + f.blocked_account + coalesce(sv.value, 0)
  from public.gamer_finances f
  left join (
    select s.gamer_id, sum(p.marketfoot_value) value
    from public.squads s join public.squad_members sm on sm.squad_id = s.id join public.players p on p.id = sm.player_id
    group by s.gamer_id
  ) sv on sv.gamer_id = f.gamer_id;
$$;

-- Wealth of every manager ranked by a settlement: live when it is the latest one of the running season, else as stored.
create or replace function public.standings_at(p_settlement uuid, p_period text default 'all')
returns table(gamer_id uuid, matchday_id uuid, total_wealth numeric, squad_value numeric, budget numeric, locked_account numeric)
language sql stable security definer set search_path = '' as $$
  with live as (
    select 1 from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id join public.seasons se on se.id = d.season_id
    where s.id = p_settlement and p_period <> 'day' and se.is_current and se.status = 'active'
      and not exists (
        select 1 from public.matchday_settlements s2 join public.matchdays d2 on d2.id = s2.matchday_id
        where s2.status = 'completed' and d2.season_id = d.season_id and (d2.number, s2.completed_at) > (d.number, s.completed_at))
  )
  select r.gamer_id, r.matchday_id, coalesce(w.total_wealth, r.total_wealth), coalesce(w.squad_value, r.squad_value), coalesce(w.budget, r.budget), coalesce(w.locked_account, r.locked_account)
  from public.ranking_snapshots r
  left join public.current_wealth() w on w.gamer_id = r.gamer_id and exists (select 1 from live)
  where r.settlement_id = p_settlement;
$$;

-- The general ranking as of now, for the server-rendered sidebar and landing page (same order as ranking_core).
create or replace function public.current_standings()
returns table(gamer_id uuid, username text, avatar_url text, rank bigint, prev_rank bigint, total_wealth numeric, squad_value numeric, budget numeric, locked_account numeric)
language sql stable security definer set search_path = '' as $$
  with settled as (
    select s.id, row_number() over (order by d.number desc, s.completed_at desc) n
    from public.matchday_settlements s join public.matchdays d on d.id = s.matchday_id join public.seasons se on se.id = d.season_id
    where s.status = 'completed' and se.is_current
  ), previous as (
    select r.gamer_id, row_number() over (order by r.total_wealth desc, r.gamer_id) rank
    from public.ranking_snapshots r join public.profiles p on p.id = r.gamer_id
    where r.settlement_id = (select id from settled where n = 2) and p.banned_at is null
  )
  select b.gamer_id, p.username, p.avatar_url, row_number() over (order by b.total_wealth desc, b.gamer_id), previous.rank, b.total_wealth, b.squad_value, b.budget, b.locked_account
  from public.standings_at((select id from settled where n = 1)) b
  join public.profiles p on p.id = b.gamer_id left join previous on previous.gamer_id = b.gamer_id
  where p.banned_at is null
  order by 4;
$$;
revoke all on function public.current_wealth(), public.standings_at(uuid, text), public.current_standings() from public, anon, authenticated;
grant execute on function public.current_wealth(), public.current_standings() to service_role;

create or replace function public.ranking_core(p_season uuid, p_metric text, p_period text, p_day integer)
returns table(
  gamer_id uuid, username text, avatar_url text, club_name text, rank bigint,
  total_wealth numeric, squad_value numeric, budget numeric, locked_account numeric,
  primes numeric, latest_primes numeric, speculation numeric, transfer_count bigint,
  bench_primes numeric, latest_bench numeric, predictions numeric, latest_predictions numeric,
  honours_points numeric, best_rank integer, top10 bigint, top20 bigint, top30 bigint
)
language sql stable security definer set search_path = '' as $$
with days as (
  select id, number from public.matchdays where season_id = p_season and number <= case when p_period = 'first' then least(p_day, 17) else p_day end
), latest as (
  select s.id from public.matchday_settlements s join days d on d.id = s.matchday_id
  where s.status = 'completed' order by d.number desc, s.completed_at desc limit 1
), base as (
  select r.gamer_id, r.total_wealth, r.squad_value, r.budget, r.locked_account
  from public.standings_at((select id from latest), p_period) r
), effects as (
  select e.gamer_id,
    sum(e.gamer_effect) filter (where sn.is_starter) primes,
    sum(e.gamer_effect) filter (where sn.is_starter and s.id = (select id from latest)) latest_primes,
    sum(e.gamer_effect) filter (where not sn.is_starter) bench,
    sum(e.gamer_effect) filter (where not sn.is_starter and s.id = (select id from latest)) latest_bench
  from public.settlement_player_effects e
  join public.matchday_squad_snapshots sn on sn.id = e.snapshot_id
  join public.matchday_settlements s on s.id = e.settlement_id
  join days d on d.id = s.matchday_id
  where e.reversed_at is null and s.status = 'completed' and (p_period <> 'second' or d.number >= 18) and (p_period <> 'day' or d.number = p_day)
  group by e.gamer_id
), sales as (
  select sq.gamer_id, t.sold_value - t.bought_value amount
  from public.direct_transfers t join public.squads sq on sq.id = t.squad_id join days d on d.id = t.matchday_id
  where t.status = 'completed' and (p_period <> 'second' or d.number >= 18) and (p_period <> 'day' or d.number = p_day)
  union all
  select l.gamer_id, (l.metadata->>'soldValue')::numeric - (l.metadata->>'boughtValue')::numeric
  from public.financial_ledger l join days d on d.id = l.matchday_id
  where l.event_type = 'mercado_execution' and l.metadata ? 'soldValue' and (p_period <> 'second' or d.number >= 18) and (p_period <> 'day' or d.number = p_day)
), sales_sum as (
  select gamer_id, sum(amount) amount, count(*) n from sales group by gamer_id
), preds as (
  select r.gamer_id, sum(r.earnings) total, sum(r.earnings) filter (where r.settlement_id = (select id from latest)) latest
  from public.prediction_results r join public.matchday_settlements s on s.id = r.settlement_id join days d on d.id = s.matchday_id
  where r.reversed_at is null and s.status = 'completed' and (p_period <> 'second' or d.number >= 18) and (p_period <> 'day' or d.number = p_day)
  group by r.gamer_id
), hon as (
  select h.gamer_id, sum(h.points) pts,
    min(h.rank) filter (where h.category = 'overall') best,
    count(*) filter (where h.category = 'overall' and h.rank <= 10) t10,
    count(*) filter (where h.category = 'overall' and h.rank <= 20) t20,
    count(*) filter (where h.category = 'overall' and h.rank <= 30) t30
  from public.gamer_honours h group by h.gamer_id
), report as (
  select p.id gamer_id, p.username, p.avatar_url, c.name club_name,
    coalesce(b.total_wealth, 0) total_wealth, coalesce(b.squad_value, 0) squad_value, coalesce(b.budget, 0) budget, coalesce(b.locked_account, 0) locked_account,
    coalesce(e.primes, 0) primes, coalesce(e.latest_primes, 0) latest_primes,
    coalesce(ss.amount, 0) speculation, coalesce(ss.n, 0) transfer_count,
    coalesce(e.bench, 0) bench_primes, coalesce(e.latest_bench, 0) latest_bench,
    coalesce(pr.total, 0) predictions, coalesce(pr.latest, 0) latest_predictions,
    coalesce(h.pts, 0) honours_points, h.best::integer best_rank, coalesce(h.t10, 0) top10, coalesce(h.t20, 0) top20, coalesce(h.t30, 0) top30,
    case p_metric
      when 'primes' then coalesce(e.primes, 0)
      when 'predictions' then coalesce(pr.total, 0)
      when 'speculation' then coalesce(ss.amount, 0)
      when 'bench' then coalesce(e.bench, 0)
      when 'honours' then coalesce(h.pts, 0)
      else coalesce(b.total_wealth, 0)
    end score
  from public.profiles p
  left join public.clubs c on c.id = p.favorite_club_id
  left join base b on b.gamer_id = p.id
  left join effects e on e.gamer_id = p.id
  left join sales_sum ss on ss.gamer_id = p.id
  left join preds pr on pr.gamer_id = p.id
  left join hon h on h.gamer_id = p.id
  where auth.uid() is not null and p.banned_at is null
    and (case when p_metric = 'honours' then h.gamer_id is not null else b.gamer_id is not null end)
)
select gamer_id, username, avatar_url, club_name,
  row_number() over (order by score desc, gamer_id) rank,
  total_wealth, squad_value, budget, locked_account, primes, latest_primes, speculation, transfer_count,
  bench_primes, latest_bench, predictions, latest_predictions, honours_points, best_rank, top10, top20, top30
from report;
$$;
revoke all on function public.ranking_core(uuid, text, text, integer) from public;

create or replace function public.read_rankings(p_season uuid,p_metric text default 'general',p_period text default 'all',p_day integer default 34,p_search text default '',p_page integer default 1)
returns table(gamer_id uuid,username text,rank bigint,total_wealth numeric,squad_value numeric,budget numeric,locked_account numeric,earnings numeric,latest_earnings numeric,speculation numeric,transfer_count bigint,bench_value numeric,bench_earnings numeric,total_count bigint)
language sql stable security definer set search_path='' as $$
with days as (
 select id,number from public.matchdays where season_id=p_season and number<=case when p_period='first' then 17 else p_day end
), latest as (
 select s.id from public.matchday_settlements s join days d on d.id=s.matchday_id where s.status='completed' order by d.number desc,s.completed_at desc limit 1
), base as (
 select r.*,p.username from public.standings_at((select id from latest),p_period) r join public.profiles p on p.id=r.gamer_id where auth.uid() is not null
), effects as (
 select e.gamer_id,
 sum(e.gamer_effect) filter(where sn.is_starter) earnings,
 sum(e.gamer_effect) filter(where sn.is_starter and s.id=(select id from latest)) latest_earnings,
 sum(e.gamer_effect) filter(where not sn.is_starter) bench_earnings
 from public.settlement_player_effects e join public.matchday_squad_snapshots sn on sn.id=e.snapshot_id join public.matchday_settlements s on s.id=e.settlement_id join days d on d.id=s.matchday_id
 where e.reversed_at is null and s.status='completed' and (p_period<>'second' or d.number>=18) and (p_period<>'day' or d.number=p_day) group by e.gamer_id
), sales as (
 select sq.gamer_id,t.sold_value-t.bought_value amount from public.direct_transfers t join public.squads sq on sq.id=t.squad_id join days d on d.id=t.matchday_id where t.status='completed' and (p_period<>'second' or d.number>=18) and (p_period<>'day' or d.number=p_day)
 union all select l.gamer_id,(l.metadata->>'soldValue')::numeric-(l.metadata->>'boughtValue')::numeric from public.financial_ledger l join days d on d.id=l.matchday_id where l.event_type='mercado_execution' and l.metadata?'soldValue' and (p_period<>'second' or d.number>=18) and (p_period<>'day' or d.number=p_day)
), report as (
 select b.gamer_id,b.username,b.total_wealth,b.squad_value,b.budget,b.locked_account,coalesce(e.earnings,0) earnings,coalesce(e.latest_earnings,0) latest_earnings,
 coalesce((select sum(amount) from sales where sales.gamer_id=b.gamer_id),0) speculation,(select count(*) from sales where sales.gamer_id=b.gamer_id) transfer_count,
 coalesce((select sum(sn.marketfoot_value) from public.matchday_squad_snapshots sn where sn.matchday_id=b.matchday_id and sn.gamer_id=b.gamer_id and not sn.is_starter),0) bench_value,coalesce(e.bench_earnings,0) bench_earnings
 from base b left join effects e on e.gamer_id=b.gamer_id
), ranked as (
 select *,row_number() over(order by case p_metric when 'gains' then earnings when 'squad' then squad_value when 'speculation' then speculation when 'bench' then bench_earnings else total_wealth end desc,gamer_id) rank from report
)
select gamer_id,username,rank,total_wealth,squad_value,budget,locked_account,earnings,latest_earnings,speculation,transfer_count,bench_value,bench_earnings,count(*) over() total_count from ranked where username ilike '%'||left(p_search,80)||'%' order by rank limit 20 offset (greatest(1,least(p_page,100000))-1)*20;
$$;
revoke all on function public.read_rankings(uuid,text,text,integer,text,integer) from public;
grant execute on function public.read_rankings(uuid,text,text,integer,text,integer) to authenticated;

create or replace function public.commit_matchday_settlement(p_actor_id uuid,p_settlement_id uuid,p_effects jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_settlement public.matchday_settlements%rowtype; x jsonb; v_before numeric; g record; v_starter boolean; v_day record; v_value numeric; v_value_after numeric; v_floor numeric := public.rule_num('market.valueFloor');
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
    -- Client, 16 Dec: the base prime also moves the MarketFoot value. The floor stops a fall; a value already below it is not lifted.
    select marketfoot_value into v_value from public.players where id=(x->>'playerId')::uuid;
    v_value_after:=greatest(least(v_floor,v_value),v_value+(x->>'normalEffect')::numeric);
    update public.players set marketfoot_value=v_value_after where id=(x->>'playerId')::uuid;
    insert into public.player_value_history(player_id,matchday_id,settlement_id,value_kind,previous_value,next_value,reason) values((x->>'playerId')::uuid,v_settlement.matchday_id,p_settlement_id,'marketfoot_value',v_value,v_value_after,'matchday_settlement');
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

create or replace function public.rollback_matchday_settlement(p_actor_id uuid, p_settlement_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_settlement public.matchday_settlements%rowtype; v_history record; v_ledger record; v_honours integer; v_value numeric; v_value_after numeric; v_floor numeric := public.rule_num('market.valueFloor');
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
  -- MarketFoot value: take back the amount this settlement really applied (after the floor), keeping any other movement.
  for v_history in select distinct on (player_id) * from public.player_value_history where settlement_id = p_settlement_id and value_kind = 'marketfoot_value' and reason = 'matchday_settlement' order by player_id, created_at desc loop
    select marketfoot_value into v_value from public.players where id = v_history.player_id for update;
    v_value_after := greatest(least(v_floor, v_value), v_value - (v_history.next_value - v_history.previous_value));
    update public.players set marketfoot_value = v_value_after, updated_at = timezone('utc', now()) where id = v_history.player_id;
    insert into public.player_value_history (player_id, matchday_id, settlement_id, value_kind, previous_value, next_value, reason) values (v_history.player_id, v_history.matchday_id, p_settlement_id, 'marketfoot_value', v_value, v_value_after, 'settlement_reversal');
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
revoke all on function public.commit_matchday_settlement(uuid,uuid,jsonb), public.rollback_matchday_settlement(uuid,uuid,text) from public;
grant execute on function public.commit_matchday_settlement(uuid,uuid,jsonb), public.rollback_matchday_settlement(uuid,uuid,text) to service_role;
