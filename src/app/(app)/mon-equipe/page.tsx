import Link from "next/link";
import { redirect } from "next/navigation";
import { frozenClubs, nextLockAt } from "@/rules/freeze";
import { RefreshAt } from "@/components/refresh-at";
import { one } from "@/lib/supabase/relation";
import { getCurrentUserId } from "@/lib/auth/session";
import { getMySquad, getPendingActivationNumber } from "@/data/repositories/squad-repository";
import { getSquadCounts } from "@/data/repositories/squad-counts-repository";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { LineupManager, type SquadMemberView } from "@/features/squad/lineup-manager";
import type { BonusState } from "@/components/team/bonus-panel";
import { bonusCatalogue } from "@/lib/bonus-catalogue";
import { ensureRulesSettings } from "@/services/rules-settings";
import { getTeamFreezeTime } from "@/rules/freeze";

export default async function MyTeamPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const userId = await getCurrentUserId(); if (!userId) redirect("/connexion");
  const requested = (await searchParams).tab;
  if (requested === "transfert") redirect("/transferts");
  const active = requested === "capitaine" ? "capitaine" : requested === "bonus" ? "bonus" : "composition";
  const squad = await getMySquad(userId);
  if (!squad) return <main className="app-page"><section className="empty-state"><h1>Votre équipe n’est pas encore créée</h1><p>Composez votre effectif de 19 joueurs pour commencer.</p><Link className="primary-action" href="/onboarding">Créer mon équipe</Link></section></main>;
  const db = createSupabaseAdminClient();
  const playerIds = (squad.squad_members ?? []).map((m) => m.player_id);
  const [{ data: current }, counts, { data: lastRun }, { data: valueRows }, pendingActivation] = await Promise.all([
    db.from("matchdays").select("id").in("status", ["open", "mercado"]).order("number").limit(1).maybeSingle(),
    getSquadCounts(playerIds),
    db.from("mercado_runs").select("executed_at").eq("status", "completed").not("executed_at", "is", null).order("executed_at", { ascending: false }).limit(1).maybeSingle(),
    playerIds.length ? db.from("player_value_history").select("player_id,previous_value,created_at").eq("value_kind", "marketfoot_value").in("player_id", playerIds).order("created_at") : Promise.resolve({ data: [] as { player_id: string; previous_value: number | string; created_at: string }[] }),
    getPendingActivationNumber(squad),
  ]);
  // Value changes per player: the value "since" a date is the value before the first change after that date.
  const valueHistory = new Map<string, { at: string; before: number }[]>();
  for (const row of valueRows ?? []) valueHistory.set(row.player_id, [...(valueHistory.get(row.player_id) ?? []), { at: row.created_at, before: Number(row.previous_value) }]);
  const { data: fixtures } = current ? await db.from("matches").select("home_club_id,away_club_id,kickoff_at,is_postponed").eq("matchday_id", current.id) : { data: [] };
  const now = new Date();
  const { settings } = await ensureRulesSettings();
  const { data: season } = await db.from("seasons").select("id").eq("is_current", true).maybeSingle();
  const { data: plays } = season ? await db.from("bonus_plays").select("matchday_id,bonus_id").eq("squad_id", squad.id).eq("season_id", season.id) : { data: [] as { matchday_id: string; bonus_id: string }[] };
  // Same rule as SQL play_bonus: the first match that is not postponed.
  const firstKickoff = (fixtures ?? []).filter((m) => !m.is_postponed).map((m) => new Date(m.kickoff_at).getTime()).sort((a, b) => a - b)[0];
  const bonus: BonusState = {
    matchdayId: current?.id ?? null,
    chosen: (plays ?? []).find((p) => p.matchday_id === current?.id)?.bonus_id ?? null,
    used: Object.fromEntries(bonusCatalogue.map((b) => [b.id, (plays ?? []).filter((p) => p.bonus_id === b.id && p.matchday_id !== current?.id).length])),
    max: Object.fromEntries(settings.bonus.list.map((b) => [b.id, b.maxPerSeason])),
    enabled: Object.fromEntries(settings.bonus.list.map((b) => [b.id, b.enabled])),
    gainPct: settings.bonus.gainPct,
    locked: firstKickoff !== undefined && now >= getTeamFreezeTime(new Date(firstKickoff)),
  };
  // Per-player freeze (client, 13 Dec): only clubs whose kickoff is within 2 h, or already played, are locked.
  const frozen = frozenClubs(fixtures ?? [], now);
  const members: SquadMemberView[] = (squad.squad_members ?? []).map((m) => ({ id: m.player_id, name: `${one(m.players)?.first_name ?? ""} ${one(m.players)?.last_name ?? ""}`.trim(), position: one(m.players)?.position ?? "—", value: Number(one(m.players)?.marketfoot_value ?? m.acquired_value), isStarter: m.is_starter, isCaptain: m.is_captain, frozen: frozen.has(one(m.players)?.club_id ?? ""), clubName: one(one(m.players)?.clubs)?.name ?? "", clubId: one(m.players)?.club_id ?? undefined, acquiredValue: Number(m.acquired_value), owners: counts.get(m.player_id)?.squads, starters: counts.get(m.player_id)?.starters, valueHistory: valueHistory.get(m.player_id) ?? [] }));
  return <main className="app-page" style={{ padding: 0 }}><RefreshAt at={nextLockAt(fixtures ?? [], now)} />{pendingActivation !== null && <p className="tm-notice" role="status">Ton équipe jouera à partir de la journée {pendingActivation}</p>}<LineupManager activeTab={active} members={members} matchdayId={current?.id ?? null} bonus={bonus} lastMercatoAt={lastRun?.executed_at ?? null}/></main>;
}
