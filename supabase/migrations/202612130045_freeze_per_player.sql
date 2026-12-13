-- docs/FREEZE_RULES_PLAN.md F1 (client, 13 Dec): transfers, line-up and captain lock per player, from his club's kickoff minus
-- the freeze offset (Barèmes freeze.hoursBeforeKickoff, 2 h); every other player stays available. A player whose match has
-- already been played in the matchday stays locked. A postponed match no longer freezes its two clubs (it kept its old
-- kickoff time, so both clubs used to stay frozen for the rest of the matchday although they did not play).
-- Functions only; no row is changed.

create or replace function public.freeze_offset() returns interval language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.settings #>> '{freeze,hoursBeforeKickoff}')::numeric from public.rules_settings s where s.is_active limit 1), 2) * interval '1 hour';
$$;

create or replace function public.club_frozen(p_matchday uuid, p_club uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.matches m
    where m.matchday_id = p_matchday and not m.is_postponed and p_club in (m.home_club_id, m.away_club_id)
      and m.kickoff_at - public.freeze_offset() <= now()
  );
$$;
revoke all on function public.freeze_offset(), public.club_frozen(uuid, uuid) from public;
grant execute on function public.freeze_offset(), public.club_frozen(uuid, uuid) to service_role;

-- Latest: 202609200011_transfer_integrity.sql. Only the TEAM_FROZEN line changes.
create or replace function public.assert_transfer_allowed(p_squad uuid,p_day uuid,p_sold uuid,p_bought uuid,p_mode text)
returns void language plpgsql security definer set search_path='' as $$
declare v_sold public.players%rowtype; v_bought public.players%rowtype; v_count integer;
begin
  perform 1 from public.squads where id=p_squad for update;
  if not exists(select 1 from public.matchdays where id=p_day and status::text=p_mode) then raise exception 'PHASE_CLOSED'; end if;
  select * into v_sold from public.players where id=p_sold;
  select * into v_bought from public.players where id=p_bought;
  if v_sold.id is null or v_bought.id is null or not v_bought.is_active or v_sold.position<>v_bought.position then raise exception 'POSITION_MISMATCH'; end if;
  if not exists(select 1 from public.squad_members where squad_id=p_squad and player_id=p_sold) or exists(select 1 from public.squad_members where squad_id=p_squad and player_id=p_bought) then raise exception 'INVALID_OWNERSHIP'; end if;
  if public.club_frozen(p_day,v_sold.club_id) or public.club_frozen(p_day,v_bought.club_id) then raise exception 'TEAM_FROZEN'; end if;
  select (select count(*) from public.direct_transfers where squad_id=p_squad and matchday_id=p_day and status='completed')+(select count(*) from public.mercado_orders where squad_id=p_squad and matchday_id=p_day and status in('pending','executed')) into v_count;
  if v_count>=4 then raise exception 'TRANSFER_QUOTA'; end if;
  if exists(select 1 from public.mercado_orders where squad_id=p_squad and matchday_id=p_day and status='pending' and (sold_player_id=p_sold or bought_player_id=p_bought)) then raise exception 'DUPLICATE_ORDER'; end if;
  if (select count(*) from (
    select sm.player_id from public.squad_members sm where sm.squad_id=p_squad and sm.player_id<>p_sold and not exists(select 1 from public.mercado_orders o where o.squad_id=p_squad and o.matchday_id=p_day and o.status='pending' and o.sold_player_id=sm.player_id)
    union all select bought_player_id from public.mercado_orders where squad_id=p_squad and matchday_id=p_day and status='pending'
    union all select p_bought
  ) projected join public.players p on p.id=projected.player_id where p.club_id=v_bought.club_id)>4 then raise exception 'CLUB_LIMIT'; end if;
end; $$;
revoke all on function public.assert_transfer_allowed(uuid,uuid,uuid,uuid,text) from public;

-- Latest: 202612010038_squad_activation.sql. Only the TEAM_FROZEN line changes: a frozen player's starter or captain flag
-- cannot change (so a frozen captain stays captain and a frozen player cannot become captain); everyone else can move.
create or replace function public.update_squad_lineup(p_gamer_id uuid,p_starter_ids uuid[],p_captain_id uuid,p_matchday_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_squad uuid; v_season uuid;
begin
  select id into v_squad from public.squads where gamer_id=p_gamer_id for update;
  if v_squad is null then raise exception 'SQUAD_NOT_FOUND'; end if;
  select season_id into v_season from public.matchdays where id=p_matchday_id and status in('open','mercado') for share;
  if v_season is null then raise exception 'MATCHDAY_NOT_OPEN'; end if;
  if cardinality(p_starter_ids)<>11 or not p_captain_id=any(p_starter_ids) then raise exception 'INVALID_LINEUP'; end if;
  if (select count(*) from public.squad_members where squad_id=v_squad and player_id=any(p_starter_ids))<>11 then raise exception 'INVALID_MEMBERS'; end if;
  if exists(select 1 from (values('GK',1),('DF',4),('MF',3),('FW',3)) expected(pos,n) where (select count(*) from public.players p where p.id=any(p_starter_ids) and p.position::text=expected.pos)<>expected.n) then raise exception 'FORMATION_REQUIRED'; end if;
  if exists(select 1 from public.squad_members sm join public.players p on p.id=sm.player_id where sm.squad_id=v_squad and public.club_frozen(p_matchday_id,p.club_id) and (sm.is_starter is distinct from (sm.player_id=any(p_starter_ids)) or sm.is_captain is distinct from (sm.player_id=p_captain_id))) then raise exception 'TEAM_FROZEN'; end if;
  if (select count(*) from public.captain_assignments a join public.matchdays m on m.id=a.matchday_id where a.squad_id=v_squad and a.player_id=p_captain_id and m.season_id=v_season and m.id<>p_matchday_id)>=6 then raise exception 'CAPTAIN_LIMIT'; end if;
  update public.squad_members set is_starter=player_id=any(p_starter_ids),is_captain=player_id=p_captain_id where squad_id=v_squad;
  -- PRD §6.2: a held-back squad does not play this matchday, so its captaincy does not count toward the season limit.
  if public.squad_plays_matchday(v_squad, p_matchday_id) then
    insert into public.captain_assignments(squad_id,matchday_id,player_id) values(v_squad,p_matchday_id,p_captain_id) on conflict(squad_id,matchday_id) do update set player_id=excluded.player_id;
  else
    delete from public.captain_assignments where squad_id=v_squad and matchday_id=p_matchday_id;
  end if;
end; $$;
revoke all on function public.update_squad_lineup(uuid,uuid[],uuid,uuid) from public;
grant execute on function public.update_squad_lineup(uuid,uuid[],uuid,uuid) to service_role;
