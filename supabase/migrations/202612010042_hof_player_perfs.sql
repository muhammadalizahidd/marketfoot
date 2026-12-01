-- Hall of Fame "Joueurs > Performances" (decision 1 Dec): one value per player per settled matchday, owned or not.
-- Before, the category summed normal_effect over every owner snapshot, so a player owned by N managers counted N times
-- and unowned players never appeared. Only the joueurs.perfs branch changes; the rest is 202612010040 verbatim.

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
    -- One value per player per settled matchday, owned or not: the real-value move written by the settlement
    -- (next_value - previous_value of its 'matchday_settlement' row), i.e. the player's own match prime.
    return query
      select h.player_id,null::uuid,d.season_id,se.name,case when p_scope='day' then d.number end,sum(h.next_value-h.previous_value)::numeric
      from public.player_value_history h
      join public.matchday_settlements st on st.id=h.settlement_id and st.status='completed'
      join public.matchdays d on d.id=st.matchday_id
      join public.seasons se on se.id=d.season_id
      where h.value_kind='real_value' and h.reason='matchday_settlement' and (p_season is null or d.season_id=p_season)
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

revoke all on function public.hall_of_fame_entries(text,text,uuid) from public;
grant execute on function public.hall_of_fame_entries(text,text,uuid) to service_role;
