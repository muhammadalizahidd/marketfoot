-- Manager profile, expanded history row (client feedback 28 Nov): one card per metric for a matchday,
-- with the manager's value and his matchday rank for that metric.
-- Ties share the same rank (rank(), not row_number()); `tied` tells the UI to show "ex æquo".
-- Population: managers settled on that matchday (they have a ranking snapshot for its last completed settlement).
-- Read-only and additive.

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
), base as (
  select g.gamer_id,
    coalesce(re.v, 0) result, coalesce(be.v, 0) bench, coalesce(bo.v, 0) bonus, bo.bonus_id,
    coalesce(pr.v, 0) predictions, coalesce(tr.v, 0) transfers
  from gamers g
  left join result re on re.gamer_id = g.gamer_id
  left join bench be on be.gamer_id = g.gamer_id
  left join bonus bo on bo.gamer_id = g.gamer_id
  left join preds pr on pr.gamer_id = g.gamer_id
  left join transfers_sum tr on tr.gamer_id = g.gamer_id
), honours as (
  -- Matchday honours, computed live with the same barème as award_season_honours:
  -- matchday primes ranking points + 5 points for the best predictions of the matchday.
  select b.gamer_id,
    (public.honours_points('matchday_primes', (rank() over (order by b.result desc))::integer)
      + case when b.predictions > 0 and rank() over (order by b.predictions desc) = 1 then 5 else 0 end)::numeric v
  from base b
), long as (
  select gamer_id, 'result' metric, result value, null::text bonus_id from base
  union all select gamer_id, 'bench', bench, null from base
  union all select gamer_id, 'bonus', bonus, bonus_id from base
  union all select gamer_id, 'predictions', predictions, null from base
  union all select h.gamer_id, 'honours', h.v, null from honours h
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
