-- A8 · Hall of Fame aggregated in SQL (PRD §16A).
-- The repository used to pull raw rows with .limit(...) and aggregate in TypeScript; the API row cap (1 000 by
-- default) silently truncated the results. Every category is now aggregated and ranked here, and the repository
-- only formats labels (period, player initials, jersey) from the returned columns.
--
-- Semantics are those of the former TypeScript code, unchanged:
--   managers.perfs    sum of settlement_player_effects.gamer_effect on STARTER snapshots, per gamer.
--   managers.banc     same on BENCH snapshots. Since A1 (202612010036) a bench prime is a tally only (no Budget /
--                     blocked-account money) but it is still stored in gamer_effect, so the category keeps its meaning.
--   managers.mercato  realised capital gain per gamer: sale price (completed direct transfers + executed Mercato
--                     orders) minus the acquired_value of the latest snapshot of that (squad, player). Sales with no
--                     snapshot are skipped.
--   joueurs.perfs     sum of normal_effect over every snapshot row of the player (one row per owning gamer, starters
--                     and bench alike), as before.
--   joueurs.achats    executed Mercato orders per bought player (count).
--   joueurs.ventes    executed Mercato orders per sold player (count).
-- Only completed, non-reversed settlements count. Entries are grouped per (entity, season) and, in the 'day' scope,
-- per matchday number too. Ranking: amount > 0 only, amount desc, then the former key "<entity>:<season name>:<number>"
-- (byte order) as tie-break; ranks are sequential (no shared ranks).
--
-- Extension point (B13, players' Mercato record): add one branch to hall_of_fame_entries() and its key to
-- hall_of_fame_categories(); hall_of_fame() and the repository need no other change.

create or replace function public.hall_of_fame_categories()
returns text[] language sql immutable set search_path='' as $$
  select array['managers.perfs','managers.banc','managers.mercato','joueurs.perfs','joueurs.achats','joueurs.ventes']
$$;

-- All entries of one category (unranked, unfiltered by amount). entity_id is the gamer for manager categories and
-- the player for player categories; gamer_id is set for manager categories only.
create or replace function public.hall_of_fame_entries(p_category text,p_scope text,p_season uuid default null)
returns table(entity_id uuid,gamer_id uuid,season_id uuid,season_name text,matchday_number integer,amount numeric)
language plpgsql stable security definer set search_path='' as $$
#variable_conflict use_column
begin
  if p_scope not in ('day','season') then raise exception 'INVALID_HOF_SCOPE'; end if;
  if p_category in ('managers.perfs','managers.banc') then
    return query
      select e.gamer_id,e.gamer_id,d.season_id,se.name,case when p_scope='day' then d.number end,sum(e.gamer_effect)::numeric
      from public.settlement_player_effects e
      join public.matchday_squad_snapshots s on s.id=e.snapshot_id
      join public.matchday_settlements st on st.id=e.settlement_id and st.status='completed'
      join public.matchdays d on d.id=st.matchday_id
      join public.seasons se on se.id=d.season_id
      where e.reversed_at is null and s.is_starter=(p_category='managers.perfs') and (p_season is null or d.season_id=p_season)
      group by 1,2,3,4,5;
  elsif p_category='managers.mercato' then
    return query
      with acquired as (
        select distinct on (sn.squad_id,sn.player_id) sn.squad_id,sn.player_id,sn.acquired_value
        from public.matchday_squad_snapshots sn order by sn.squad_id,sn.player_id,sn.frozen_at desc,sn.id
      ), sales as (
        select t.squad_id,t.sold_player_id,t.sold_value price,t.matchday_id from public.direct_transfers t where t.status='completed'
        union all
        select o.squad_id,o.sold_player_id,o.submitted_sold_value,o.matchday_id from public.mercado_orders o where o.status='executed'
      )
      select sq.gamer_id,sq.gamer_id,d.season_id,se.name,case when p_scope='day' then d.number end,sum(x.price-a.acquired_value)::numeric
      from sales x
      join acquired a on a.squad_id=x.squad_id and a.player_id=x.sold_player_id
      join public.squads sq on sq.id=x.squad_id
      join public.matchdays d on d.id=x.matchday_id
      join public.seasons se on se.id=d.season_id
      where p_season is null or d.season_id=p_season
      group by 1,2,3,4,5;
  elsif p_category='joueurs.perfs' then
    return query
      select e.player_id,null::uuid,d.season_id,se.name,case when p_scope='day' then d.number end,sum(e.normal_effect)::numeric
      from public.settlement_player_effects e
      join public.matchday_settlements st on st.id=e.settlement_id and st.status='completed'
      join public.matchdays d on d.id=st.matchday_id
      join public.seasons se on se.id=d.season_id
      where e.reversed_at is null and (p_season is null or d.season_id=p_season)
      group by 1,2,3,4,5;
  elsif p_category in ('joueurs.achats','joueurs.ventes') then
    return query
      select case when p_category='joueurs.achats' then o.bought_player_id else o.sold_player_id end,null::uuid,d.season_id,se.name,
             case when p_scope='day' then d.number end,count(*)::numeric
      from public.mercado_orders o
      join public.matchdays d on d.id=o.matchday_id
      join public.seasons se on se.id=d.season_id
      where o.status='executed' and (p_season is null or d.season_id=p_season)
      group by 1,2,3,4,5;
  -- B13 (players' Mercato record): add the new category branch here.
  else
    raise exception 'UNKNOWN_HOF_CATEGORY';
  end if;
end; $$;

-- Podium + top 10 per category, plus the viewer's best entry when it is outside the top 10 (manager categories).
-- p_category limits the work to one category (the page shows one at a time); null returns every category.
-- Display columns: username/avatar_url for managers, first_name/last_name/club_name (current club, for the jersey)
-- for players. Rows come ordered by category then rank.
create or replace function public.hall_of_fame(p_scope text,p_season uuid default null,p_viewer uuid default null,p_category text default null)
returns table(category text,rank integer,entity_id uuid,gamer_id uuid,username text,avatar_url text,first_name text,last_name text,club_name text,
              season_name text,matchday_number integer,amount numeric,is_me boolean)
language sql stable security definer set search_path='' as $$
  with cats as (
    -- An unknown p_category reaches hall_of_fame_entries() and raises UNKNOWN_HOF_CATEGORY.
    select c from unnest(case when p_category is null then public.hall_of_fame_categories() else array[p_category] end) c
  ), ranked as (
    select c category,x.*,row_number() over (partition by c order by x.amount desc,
             (x.entity_id::text||':'||x.season_name||':'||coalesce(x.matchday_number::text,'null')) collate "C")::integer rank
    from cats cross join lateral public.hall_of_fame_entries(c,p_scope,p_season) x
    where x.amount>0
  ), mine as (
    select r.category,min(r.rank) rank from ranked r where p_viewer is not null and r.gamer_id=p_viewer group by r.category
  )
  select r.category,r.rank,r.entity_id,r.gamer_id,pr.username,pr.avatar_url,pl.first_name,pl.last_name,cl.name,
         r.season_name,r.matchday_number,r.amount,coalesce(p_viewer is not null and r.gamer_id=p_viewer,false)
  from ranked r
  left join mine m on m.category=r.category
  left join public.profiles pr on pr.id=r.gamer_id
  left join public.players pl on r.gamer_id is null and pl.id=r.entity_id
  left join public.clubs cl on cl.id=pl.club_id
  where r.rank<=10 or r.rank=m.rank
  order by r.category,r.rank
$$;

revoke all on function public.hall_of_fame_categories() from public;
revoke all on function public.hall_of_fame_entries(text,text,uuid) from public;
revoke all on function public.hall_of_fame(text,uuid,uuid,text) from public;
grant execute on function public.hall_of_fame_categories() to service_role;
grant execute on function public.hall_of_fame_entries(text,text,uuid) to service_role;
grant execute on function public.hall_of_fame(text,uuid,uuid,text) to service_role;
