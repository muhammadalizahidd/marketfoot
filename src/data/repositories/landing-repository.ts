import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { calculateStandings, type Standing } from "@/rules/league";
import { getTeamFreezeTime } from "@/rules/freeze";
import { marketfootRulesConfig } from "@/rules/config";

/**
 * Public data for the logged-out landing page (PRODUCT.md: live public data only, never squads or private gamer data).
 * Read with the admin client on the server; every field below is already public inside the app.
 */
export type LandingPlayer = { id: string; name: string; club: string; position: "GK" | "DF" | "MF" | "FW"; value: number };
export type LandingFixture = { id: string; home: string; away: string; homeScore: number | null; awayScore: number | null; kickoffAt: string; postponed: boolean };
export type LandingManager = { rank: number; username: string; avatarUrl: string | null; wealth: number };
export type LandingData = {
  nextMatch: { kickoffAt: string; freezeAt: string; home: string; away: string } | null;
  matchday: number | null;
  fixtures: LandingFixture[];
  standings: Standing[];
  /** Most valuable legal 19-man squad (3 G, 6 D, 5 M, 5 A, max 4 per club): best 4-3-3 on the pitch, the rest on the bench. */
  eleven: LandingPlayer[];
  bench: LandingPlayer[];
  topPlayers: LandingPlayer[];
  managers: LandingManager[];
  playerCount: number;
  initialBudget: number;
};

const playerName = (first: string, last: string) => `${first ? `${first.endsWith(".") ? first : `${first[0]}.`} ` : ""}${last}`.trim();

/**
 * The most valuable squad a gamer could legally hold (greedy by value, squad shape and the per-club limit from the rules),
 * split like the Composition screen: the best 1-4-3-3 starts, the other eight sit on the bench.
 */
function mostValuableSquad(players: LandingPlayer[]): { eleven: LandingPlayer[]; bench: LandingPlayer[] } {
  const { positions, maxPlayersPerClub } = marketfootRulesConfig.squad;
  const need: Record<string, number> = { ...positions };
  const perClub = new Map<string, number>();
  const squad: LandingPlayer[] = [];
  for (const p of players) {
    if (!need[p.position] || (perClub.get(p.club) ?? 0) >= maxPlayersPerClub) continue;
    need[p.position] -= 1;
    perClub.set(p.club, (perClub.get(p.club) ?? 0) + 1);
    squad.push(p);
  }
  const starters: Record<string, number> = { GK: 1, DF: 4, MF: 3, FW: 3 };
  const eleven: LandingPlayer[] = [];
  const bench: LandingPlayer[] = [];
  for (const p of squad) (starters[p.position]-- > 0 ? eleven : bench).push(p);
  return { eleven, bench };
}

export async function getLandingData(): Promise<LandingData> {
  const db = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  const [{ data: season }, { data: clubs }, { data: players, count }] = await Promise.all([
    db.from("seasons").select("id").eq("is_current", true).maybeSingle(),
    db.from("clubs").select("id,name"),
    db.from("players").select("id,first_name,last_name,position,marketfoot_value,club_id", { count: "exact" }).eq("is_active", true).order("marketfoot_value", { ascending: false }).limit(400),
  ]);
  const clubName = new Map((clubs ?? []).map((c) => [c.id as string, c.name as string]));
  const ranked: LandingPlayer[] = (players ?? []).map((p) => ({
    id: p.id, name: playerName(p.first_name ?? "", p.last_name ?? ""), club: clubName.get(p.club_id) ?? "", position: p.position, value: Number(p.marketfoot_value),
  }));

  const { data: days } = season ? await db.from("matchdays").select("id,number,status").eq("season_id", season.id).order("number") : { data: [] };
  const dayIds = (days ?? []).map((d) => d.id);
  const { data: matches } = dayIds.length
    ? await db.from("matches").select("id,matchday_id,home_club_id,away_club_id,home_score,away_score,kickoff_at,is_postponed").in("matchday_id", dayIds).order("kickoff_at")
    : { data: [] };
  const allMatches = matches ?? [];

  // Current matchday: the latest one not settled yet (same rule as the Ligue 1 page), else the last one.
  const current = [...(days ?? [])].reverse().find((d) => ["open", "mercado", "closed"].includes(d.status)) ?? days?.at(-1);
  const fixtures: LandingFixture[] = allMatches.filter((m) => m.matchday_id === current?.id).map((m) => ({
    id: m.id, home: clubName.get(m.home_club_id) ?? "", away: clubName.get(m.away_club_id) ?? "",
    homeScore: m.home_score, awayScore: m.away_score, kickoffAt: m.kickoff_at, postponed: m.is_postponed,
  }));

  const playedUpTo = new Set((days ?? []).filter((d) => d.number <= (current?.number ?? Infinity)).map((d) => d.id));
  const participating = new Set(allMatches.flatMap((m) => [m.home_club_id, m.away_club_id]));
  const standings = calculateStandings((clubs ?? []).filter((c) => participating.has(c.id)), allMatches.filter((m) => playedUpTo.has(m.matchday_id)));

  const next = allMatches.find((m) => !m.is_postponed && m.kickoff_at > nowIso);
  const firstOfDay = next ? allMatches.find((m) => m.matchday_id === next.matchday_id && !m.is_postponed) : undefined;
  const nextMatch = next ? {
    kickoffAt: next.kickoff_at,
    freezeAt: getTeamFreezeTime(new Date(firstOfDay?.kickoff_at ?? next.kickoff_at)).toISOString(),
    home: clubName.get(next.home_club_id) ?? "", away: clubName.get(next.away_club_id) ?? "",
  } : null;

  // Top 3 managers by total wealth at the last completed settlement (the public general ranking).
  const { data: settlement } = await db.from("matchday_settlements").select("id").eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle();
  const { data: snapshots } = settlement
    ? await db.from("ranking_snapshots").select("gamer_id,general_rank,total_wealth").eq("settlement_id", settlement.id).order("general_rank").limit(3)
    : { data: [] };
  const { data: profiles } = snapshots?.length ? await db.from("profiles").select("id,username,avatar_url").in("id", snapshots.map((s) => s.gamer_id)) : { data: [] };
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const managers: LandingManager[] = (snapshots ?? []).flatMap((s) => {
    const p = profileById.get(s.gamer_id);
    return p ? [{ rank: s.general_rank, username: p.username, avatarUrl: p.avatar_url, wealth: Number(s.total_wealth) }] : [];
  });

  return {
    nextMatch, matchday: current?.number ?? null, fixtures, standings,
    ...mostValuableSquad(ranked), topPlayers: ranked.slice(0, 8), managers,
    playerCount: count ?? ranked.length, initialBudget: marketfootRulesConfig.initialBudget.flat,
  };
}
