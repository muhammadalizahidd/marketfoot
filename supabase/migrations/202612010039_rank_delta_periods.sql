-- A6 (PRD v1.3 §15.1): rank-change arrows computed with the SAME period as the ranking shown.
--
-- * ranking_core: the 'first' period now honours p_day (through least(p_day, 17)) instead of always
--   reading through matchday 17, so a first-half ranking can be read "as of" any first-half matchday.
--   Body otherwise copied unchanged from the latest definition (202611150030_ranking_table.sql).
-- * read_ranking_table: the previous rank is read at the previous SETTLED matchday inside the same window.
--     - anchor   = latest completed-settled matchday <= p_day inside the window
--                  ('all': 1..p_day, 'first': 1..min(p_day, 17), 'second': 18..p_day, 'day': exactly p_day);
--     - previous = latest completed-settled matchday before the anchor inside the same window
--                  ('day': any earlier settled matchday, i.e. the previous matchday's single-day ranking,
--                  which is what the "Journée" view shows today).
--     - no anchor or no previous (first settled matchday of the season or of a half) -> prev_rank null (no arrow).
--   Anchoring on settled matchdays also fixes the arrows vanishing when p_day is the open (unsettled) matchday.
--   This anchoring applies to the settlement-driven metrics (general, primes, predictions, bench). The
--   live metric 'speculation' (completed transfers of the open matchday count immediately) compares with
--   p_day - 1 inside the same window instead ('day': matchday p_day - 1; 'first'/'second': through
--   hi - 1, null on the first matchday of the half; 'all': null at matchday 1).
-- * Palmarès (honours): ranking_honours_prev() gives the honours rank as of the latest completed settlement.
-- Signatures, return types and grants are unchanged; ranking_honours_prev is internal (no grant).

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
  from public.ranking_snapshots r where r.settlement_id = (select id from latest)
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

-- Palmarès previous rank: the all-time honours ranking as it stood before the latest completed settlement
-- (across seasons, since Palmarès is all-time and its "now" ranking ignores the season and the matchday).
-- An honour row counts in the previous state when
--   * gamer_honours.settlement_id exists (added by lane A5) and the row is tied to another settlement, or
--   * the row has no settlement (season-end honours, older rows, or the column is absent) and it was awarded
--     strictly before that settlement completed.
-- Limitation without settlement_id: honours are only timestamped (awarded_at), so the previous state is
-- "awarded before the latest settlement completed"; honours written later (e.g. "Terminer la saison")
-- therefore show up as movement until the next settlement. No completed settlement -> no rows (no arrows).
create or replace function public.ranking_honours_prev()
returns table(gamer_id uuid, rank bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_latest uuid;
  v_completed timestamptz;
  v_has_settlement boolean;
begin
  if auth.uid() is null then return; end if;
  select s.id, s.completed_at into v_latest, v_completed
  from public.matchday_settlements s
  where s.status = 'completed' and s.completed_at is not null
  order by s.completed_at desc, s.created_at desc limit 1;
  if v_latest is null then return; end if;
  select exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'gamer_honours' and c.column_name = 'settlement_id'
  ) into v_has_settlement;
  return query execute format($q$
    with hon as (
      select h.gamer_id, sum(h.points) pts from public.gamer_honours h
      where %s
      group by h.gamer_id
    )
    select p.id, row_number() over (order by h.pts desc, p.id)
    from public.profiles p join hon h on h.gamer_id = p.id
    where p.banned_at is null
  $q$,
    case when v_has_settlement
      then '(case when h.settlement_id is not null then h.settlement_id <> $1 else h.awarded_at < $2 end)'
      else 'h.awarded_at < $2'
    end)
  using v_latest, v_completed;
end;
$$;
revoke all on function public.ranking_honours_prev() from public;

create or replace function public.read_ranking_table(
  p_season uuid, p_metric text default 'general', p_period text default 'all', p_day integer default 34,
  p_search text default '', p_page integer default 1, p_page_size integer default 10,
  p_sort text default 'rank', p_dir text default 'asc', p_friends_only boolean default false
)
returns table(
  gamer_id uuid, username text, avatar_url text, club_name text, rank bigint, prev_rank bigint,
  total_wealth numeric, squad_value numeric, budget numeric, locked_account numeric,
  primes numeric, latest_primes numeric, speculation numeric, transfer_count bigint,
  bench_primes numeric, latest_bench numeric, predictions numeric, latest_predictions numeric,
  honours_points numeric, best_rank integer, top10 bigint, top20 bigint, top30 bigint, total_count bigint
)
language sql stable security definer set search_path = '' as $$
with now_rows as (
  select * from public.ranking_core(p_season, p_metric, p_period, p_day)
), settled as (
  select distinct m.number from public.matchdays m
  join public.matchday_settlements s on s.matchday_id = m.id
  where m.season_id = p_season and s.status = 'completed'
), win as (
  select case when p_period = 'second' then 18 else 1 end lo,
         case when p_period = 'first' then least(p_day, 17) else p_day end hi
), anchor as (
  select case when p_period = 'day' then (select max(st.number) from settled st where st.number = p_day)
              else (select max(st.number) from settled st, win w where st.number between w.lo and w.hi) end n
), prev_day as (
  select case
    -- Live metric: speculation counts completed transfers of every matchday up to p_day, settled or not,
    -- so the "now" ranking already moves during the open matchday. Compare strictly with p_day - 1
    -- inside the same window; anchoring on settled matchdays would shift the comparison point back.
    when p_metric = 'speculation' and p_period = 'day' then nullif(greatest(p_day - 1, 0), 0)
    when p_metric = 'speculation' then (select case when w.hi - 1 >= w.lo then w.hi - 1 end from win w)
    -- Settlement-driven metrics only change when a matchday is settled: compare the latest settled state
    -- with the previous settled state inside the window (equal to p_day - 1 when p_day is settled).
    when p_period = 'day' then (select max(st.number) from settled st where st.number < (select n from anchor))
    else (select max(st.number) from settled st, win w where st.number >= w.lo and st.number < (select n from anchor)) end n
), before_rows as (
  select b.gamer_id, b.rank from public.ranking_core(p_season, p_metric, p_period, (select n from prev_day)) b
  where p_metric <> 'honours' and (select n from prev_day) is not null
  union all
  select h.gamer_id, h.rank from public.ranking_honours_prev() h where p_metric = 'honours'
), picked as (
  select n.*, b.rank prev_rank
  from now_rows n left join before_rows b on b.gamer_id = n.gamer_id
  where n.username ilike '%' || left(p_search, 80) || '%'
    and (not p_friends_only or n.gamer_id = auth.uid()
         or exists (select 1 from public.friendships f where f.follower_id = auth.uid() and f.followed_id = n.gamer_id))
)
select gamer_id, username, avatar_url, club_name, rank, prev_rank,
  total_wealth, squad_value, budget, locked_account, primes, latest_primes, speculation, transfer_count,
  bench_primes, latest_bench, predictions, latest_predictions, honours_points, best_rank, top10, top20, top30,
  count(*) over () total_count
from picked
order by
  case when p_sort = 'username' and p_dir <> 'desc' then lower(username) end asc,
  case when p_sort = 'username' and p_dir = 'desc' then lower(username) end desc,
  case when p_sort = 'club' and p_dir <> 'desc' then lower(coalesce(club_name, '')) end asc,
  case when p_sort = 'club' and p_dir = 'desc' then lower(coalesce(club_name, '')) end desc,
  (case p_sort
     when 'squad_value' then squad_value when 'budget' then budget when 'total_wealth' then total_wealth
     when 'primes' then primes when 'latest_primes' then latest_primes
     when 'speculation' then speculation when 'transfer_count' then transfer_count::numeric
     when 'bench_primes' then bench_primes when 'latest_bench' then latest_bench
     when 'predictions' then predictions when 'latest_predictions' then latest_predictions
     when 'honours_points' then honours_points when 'best_rank' then coalesce(best_rank, 1000000)::numeric
     when 'top10' then top10::numeric when 'top20' then top20::numeric when 'top30' then top30::numeric
     else rank::numeric end)
  * (case when p_dir = 'desc' then -1 else 1 end) asc,
  rank asc
limit greatest(1, least(p_page_size, 50))
offset (greatest(1, least(p_page, 100000)) - 1) * greatest(1, least(p_page_size, 50));
$$;
revoke all on function public.read_ranking_table(uuid, text, text, integer, text, integer, integer, text, text, boolean) from public;
grant execute on function public.read_ranking_table(uuid, text, text, integer, text, integer, integer, text, text, boolean) to authenticated;
