import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ensureRulesSettings } from "@/services/rules-settings";
import { one } from "@/lib/supabase/relation";
import { explainPlayerMatchEffect, teamResultOf, type EarningLine, type PlayerMatchInput } from "@/rules";

export type SheetMatch = { id: string; matchday_id: string; home_club_id: string; away_club_id: string; home_score: number | null; away_score: number | null; is_postponed: boolean };
export type SheetPlayer = {
  id: string;
  name: string;
  /** Figma position letter: G, D, M, A. */
  position: "G" | "D" | "M" | "A";
  order: number;
  /** "starter" / "sub" are on the official sheet; "out" = club player not on the sheet ("Hors groupe"). */
  group: "starter" | "sub" | "out";
  minutes: number;
  played: boolean;
  substitutedOut: boolean;
  goals: number;
  assists: number;
  penaltiesScored: number;
  penaltiesMissed: number;
  ownGoals: number;
  yellow: number;
  red: number;
  cleanSheet: boolean;
  /** Match prime (team result included, no captain bonus); null while the score is not known. */
  prime: number | null;
  /** True when the prime comes from a completed, non-reversed settlement rather than the live barème. */
  settled: boolean;
  lines: EarningLine[];
};
export type SheetTeam = { clubId: string; starters: SheetPlayer[]; subs: SheetPlayer[]; out: SheetPlayer[] };
export type MatchSheet = { home: SheetTeam; away: SheetTeam; hasSheet: boolean; unavailable: boolean };

const letter = { GK: "G", DF: "D", MF: "M", FW: "A" } as const;
const order = { GK: 0, DF: 1, MF: 2, FW: 3 } as const;
type Position = keyof typeof letter;

/**
 * Public match sheet (PRD §26.2): every player of both clubs with minutes, events and the match prime.
 * The prime is the same barème as the player profile (explainPlayerMatchEffect); once the matchday is settled the
 * stored per-player effect (settlement_player_effects.normal_effect, identical for every owner) wins.
 */
export async function getMatchSheet(match: SheetMatch): Promise<MatchSheet> {
  await ensureRulesSettings();
  const db = createSupabaseAdminClient();
  const clubs = [match.home_club_id, match.away_club_id];
  const [{ data: stats, error }, { data: roster }] = await Promise.all([
    db.from("player_match_stats").select("player_id,started,minutes_played,goals,assists,own_goals,yellow_cards,red_cards,penalties_scored,penalties_missed,penalties_saved,saves,substitutions_out").eq("match_id", match.id),
    db.from("players").select("id,club_id,first_name,last_name,position").in("club_id", clubs).eq("is_active", true),
  ]);
  const statIds = (stats ?? []).map((stat) => stat.player_id);
  const known = new Set((roster ?? []).map((player) => player.id));
  const missing = statIds.filter((id) => !known.has(id));
  const { data: extra } = missing.length ? await db.from("players").select("id,club_id,first_name,last_name,position").in("id", missing) : { data: [] };
  const players = [...(roster ?? []), ...(extra ?? [])];

  // Stored primes of the settled matchday (any owner's row: normal_effect excludes the captain bonus).
  const stored = new Map<string, number>();
  if (statIds.length || players.length) {
    const { data: effects } = await db.from("settlement_player_effects")
      .select("player_id,normal_effect,matchday_settlements!inner(matchday_id,status)")
      .eq("matchday_settlements.matchday_id", match.matchday_id).eq("matchday_settlements.status", "completed")
      .is("reversed_at", null).in("player_id", players.map((player) => player.id));
    for (const row of effects ?? []) if (one(row.matchday_settlements)) stored.set(row.player_id, Number(row.normal_effect));
  }

  const scored = !match.is_postponed && match.home_score !== null && match.away_score !== null;
  const statBy = new Map((stats ?? []).map((stat) => [stat.player_id, stat]));
  const build = (player: (typeof players)[number]): SheetPlayer & { clubId: string } => {
    const stat = statBy.get(player.id);
    const isHome = player.club_id === match.home_club_id;
    const goalsFor = (isHome ? match.home_score : match.away_score) ?? 0;
    const goalsAgainst = (isHome ? match.away_score : match.home_score) ?? 0;
    const input: PlayerMatchInput = {
      started: stat?.started ?? false, minutesPlayed: stat?.minutes_played ?? 0, goals: stat?.goals ?? 0, assists: stat?.assists ?? 0, ownGoals: stat?.own_goals ?? 0,
      yellowCards: stat?.yellow_cards ?? 0, redCards: stat?.red_cards ?? 0, penaltiesScored: stat?.penalties_scored ?? 0, penaltiesMissed: stat?.penalties_missed ?? 0,
      penaltiesSaved: stat?.penalties_saved ?? 0, saves: stat?.saves ?? 0, substitutionsOut: stat?.substitutions_out ?? 0, goalsConceded: goalsAgainst,
    };
    // Same defensive rule as the player profile: no minutes, no match facts.
    if (input.minutesPlayed === 0) Object.assign(input, { started: false, goals: 0, assists: 0, ownGoals: 0, yellowCards: 0, redCards: 0, penaltiesScored: 0, penaltiesMissed: 0, penaltiesSaved: 0, saves: 0, substitutionsOut: 0 });
    const position = (player.position in letter ? player.position : "MF") as Position;
    const explained = scored ? explainPlayerMatchEffect(position, input, teamResultOf(isHome, goalsFor, goalsAgainst)) : null;
    const settled = scored && stored.has(player.id);
    const first = (player.first_name ?? "").trim();
    return {
      id: player.id, clubId: player.club_id, name: first ? `${first[0]}. ${player.last_name}` : player.last_name,
      position: letter[position], order: order[position],
      group: !stat ? "out" : stat.started ? "starter" : "sub",
      minutes: input.minutesPlayed, played: input.minutesPlayed > 0, substitutedOut: (input.substitutionsOut ?? 0) > 0,
      goals: input.goals, assists: input.assists, penaltiesScored: input.penaltiesScored, penaltiesMissed: input.penaltiesMissed, ownGoals: input.ownGoals,
      yellow: input.yellowCards, red: input.redCards, cleanSheet: input.minutesPlayed > 0 && scored && goalsAgainst === 0 && (position === "GK" || position === "DF"),
      prime: settled ? stored.get(player.id)! : explained?.total ?? null, settled, lines: explained?.lines ?? [],
    };
  };
  const all = players.map(build);
  const byPosition = (a: SheetPlayer, b: SheetPlayer) => a.order - b.order || a.name.localeCompare(b.name, "fr");
  // Substitutes who came on first (Figma), then the unused ones.
  const subsOrder = (a: SheetPlayer, b: SheetPlayer) => Number(b.played) - Number(a.played) || byPosition(a, b);
  const team = (clubId: string): SheetTeam => {
    const mine = all.filter((player) => player.clubId === clubId);
    return {
      clubId,
      starters: mine.filter((player) => player.group === "starter").sort(byPosition),
      subs: mine.filter((player) => player.group === "sub").sort(subsOrder),
      out: mine.filter((player) => player.group === "out").sort(byPosition),
    };
  };
  return { home: team(match.home_club_id), away: team(match.away_club_id), hasSheet: (stats ?? []).length > 0, unavailable: Boolean(error) };
}
