-- Client rule (Nov 2026): a manager must not be able to see another manager's squad.
-- Until now any signed-in user could read every squad and squad member straight from the API (policy `using (true)`).
-- Reads are now limited to the owner and admins. Everything else that needs other squads already runs with the
-- service role (server repositories) or inside security-definer functions (rankings, transfers, settlement), so it is unaffected.
-- Past line-ups stay readable through matchday_squad_snapshots: the profile history shows them on purpose.
drop policy if exists "Gamers can read squads" on public.squads;
create policy "Gamers can read own squad" on public.squads for select to authenticated
  using (gamer_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Gamers can read squad members" on public.squad_members;
create policy "Gamers can read own squad members" on public.squad_members for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.squads s where s.id = squad_members.squad_id and s.gamer_id = (select auth.uid()))
  );
