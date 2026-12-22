import { ensureRulesSettings } from "@/services/rules-settings";
import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { marketReasons } from "@/data/repositories/market-history-repository";
import { getSquadCounts } from "@/data/repositories/squad-counts-repository";
import { one } from "@/lib/supabase/relation";
import { clubCode } from "@/lib/club-codes";
import { explainPlayerMatchEffect, teamResultOf, type EarningLine, type PlayerMatchInput } from "@/rules";

export type MatchRow = {
  day: number;
  kickoff: string;
  home: string;
  away: string;
  homeId: string;
  awayId: string;
  /** Link target of the match page on /ligue-1. */
  matchHref: string;
  homeScore: number;
  awayScore: number;
  /** Result from the player's club point of view. */
  result: "win" | "draw" | "loss";
  minutes: number;
  started: boolean;
  substitutedOut: boolean;
  played: boolean;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  ownGoals: number;
  total: number;
  lines: EarningLine[];
  /** True when `total` is the amount stored by the completed matchday settlement; false = live estimate with today's barème. */
  settled?: boolean;
};
export type ActivityEvent = { id: string; at: string; kind: "achat" | "vente" | "mercato" | "primes"; label: string; impact: number; value: number };
export type PlayerProfile = {
  id: string;
  firstName: string;
  lastName: string;
  position: "GK" | "DF" | "MF" | "FW";
  club: { id: string; name: string; short: string; code: string };
  value: number;
  initialValue: number;
  changePct: number;
  form: ("V" | "N" | "D")[];
  /** Squads holding the player and, of those, line-ups starting him; null while hidden (before the end of the first Mercato). */
  squads: { holders: number; starters: number } | null;
  /** Signed-in gamer's purchase; `chartIndex` places it on `matchdayValues` (0 = first point, fractional between points). */
  owned: { acquiredValue: number; acquiredAt: string; chartIndex: number } | null;
  /** False once the player has left Ligue 1 (PRD §11.8): the value is frozen and primes count as 0. */
  active: boolean;
  primes: number;
  /** Primes of the matches played since the signed-in gamer bought the player (0 when not owned). */
  primesSincePurchase: number;
  /** Every market-driven change of the Marketfoot value: direct purchases/sales and Mercato demand (reversals included). */
  marketTotal: number;
  mercatoSincePurchase: number;
  mercatoTotal: number;
  mercatoLast: number;
  perf: { played: number; started: number; notPlayed: number; goals: number; penalties: number; penaltiesMissed: number; ownGoals: number; assists: number; yellow: number; red: number };
  /** Purchases and sales over the current season, and today's (Paris day). */
  market: { buys: number; sells: number; todayBuys: number; todaySells: number };
  /** Marketfoot value at the close of each opened matchday of the season (the running one shows the current value). */
  matchdayValues: { day: number; value: number }[];
  chart: { day: number; amount: number }[];
  /** Marketfoot value over time: the initial value, then the value after every change (Mercato, primes, admin). */
  valueSeries: { at: string; value: number; reason: string }[];
  rows: MatchRow[];
};

type Matchday = { id: string; number: number; season_id: string };
type Fixture = { id: string; kickoff_at: string; home_club_id: string; away_club_id: string; home_score: number | null; away_score: number | null; is_postponed: boolean; matchdays: Matchday | Matchday[] | null };

const startOfParisDay = () => {
  const now = new Date();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const offset = (new Date(now.toLocaleString("en-US", { timeZone: "Europe/Paris" })).getTime() - new Date(now.toLocaleString("en-US", { timeZone: "UTC" })).getTime()) / 60000;
  return new Date(new Date(`${day}T00:00:00Z`).getTime() - offset * 60000);
};

export async function getPlayerProfile(playerId: string, userId?: string): Promise<PlayerProfile | null> {
  await ensureRulesSettings();
  if (!/^[0-9a-f-]{36}$/i.test(playerId)) return null;
  const db = createSupabaseAdminClient();
  const { data: player } = await db.from("players").select("id,first_name,last_name,position,club_id,marketfoot_value,is_active,clubs(id,name,short_name)").eq("id", playerId).maybeSingle();
  if (!player) return null;
  const club = one(player.clubs);
  const clubId = player.club_id as string;
  const { data: season } = await db.from("seasons").select("id").order("is_current", { ascending: false }).order("starts_on", { ascending: false }).limit(1).maybeSingle();
  const since = startOfParisDay().toISOString();
  const { data: seasonDays } = season ? await db.from("matchdays").select("id,number,opens_at,closes_at").eq("season_id", season.id).order("number") : { data: [] };
  const dayIds = (seasonDays ?? []).map((day) => day.id);
  const [{ data: history }, { data: stats }, { data: fixtures }, { data: clubs }, squadCounts, owned, { data: boughtDirect }, { data: soldDirect }, { data: boughtOrders }, { data: soldOrders }] = await Promise.all([
    db.from("player_value_history").select("id,value_kind,reason,previous_value,next_value,created_at,matchday_id,settlement_id").eq("player_id", playerId).order("created_at"),
    db.from("player_match_stats").select("match_id,started,minutes_played,goals,assists,own_goals,yellow_cards,red_cards,penalties_scored,penalties_missed,penalties_saved,saves,substitutions_out").eq("player_id", playerId),
    db.from("matches").select("id,kickoff_at,home_club_id,away_club_id,home_score,away_score,is_postponed,matchdays!inner(id,number,season_id)").or(`home_club_id.eq.${clubId},away_club_id.eq.${clubId}`).order("kickoff_at"),
    db.from("clubs").select("id,name,short_name"),
    getSquadCounts([playerId]),
    userId ? db.from("squad_members").select("acquired_value,acquired_at,squads!inner(gamer_id)").eq("player_id", playerId).eq("squads.gamer_id", userId).maybeSingle() : Promise.resolve({ data: null }),
    db.from("direct_transfers").select("created_at").eq("bought_player_id", playerId).eq("status", "completed").in("matchday_id", dayIds),
    db.from("direct_transfers").select("created_at").eq("sold_player_id", playerId).eq("status", "completed").in("matchday_id", dayIds),
    db.from("mercado_orders").select("updated_at").eq("bought_player_id", playerId).eq("status", "executed").in("matchday_id", dayIds),
    db.from("mercado_orders").select("updated_at").eq("sold_player_id", playerId).eq("status", "executed").in("matchday_id", dayIds),
  ]);
  const settledPrimes = await storedPrimes(history ?? []);
  const shorts = new Map((clubs ?? []).map((item) => [item.id, clubCode(item.name)]));
  const statByMatch = new Map((stats ?? []).map((stat) => [stat.match_id, stat]));
  const ownMatches = ((fixtures ?? []) as unknown as Fixture[]).filter((match) => one(match.matchdays)?.season_id === season?.id && !match.is_postponed && match.home_score !== null && match.away_score !== null);

  const explainMatch = (match: Fixture) => {
    const isHome = match.home_club_id === clubId;
    const goalsFor = (isHome ? match.home_score : match.away_score)!;
    const goalsAgainst = (isHome ? match.away_score : match.home_score)!;
    const stat = statByMatch.get(match.id);
    const input: PlayerMatchInput = {
      started: stat?.started ?? false, minutesPlayed: stat?.minutes_played ?? 0, goals: stat?.goals ?? 0, assists: stat?.assists ?? 0, ownGoals: stat?.own_goals ?? 0, yellowCards: stat?.yellow_cards ?? 0,
      redCards: stat?.red_cards ?? 0, penaltiesScored: stat?.penalties_scored ?? 0, penaltiesMissed: stat?.penalties_missed ?? 0, penaltiesSaved: stat?.penalties_saved ?? 0, saves: stat?.saves ?? 0,
      substitutionsOut: stat?.substitutions_out ?? 0, goalsConceded: goalsAgainst,
    };
    // Defensive: a stat line with no minutes cannot carry match facts (the rules module rejects it), so ignore them.
    if (input.minutesPlayed === 0) Object.assign(input, { started: false, goals: 0, assists: 0, ownGoals: 0, yellowCards: 0, redCards: 0, penaltiesScored: 0, penaltiesMissed: 0, penaltiesSaved: 0, saves: 0, substitutionsOut: 0 });
    return { isHome, goalsFor, goalsAgainst, input, explained: explainPlayerMatchEffect(player.position, input, teamResultOf(isHome, goalsFor, goalsAgainst)) };
  };
  const explainedByMatch = new Map(ownMatches.map((match) => [match.id, explainMatch(match)]));
  // The stored prime is one figure per matchday. When the club played several completed fixtures in the same matchday
  // (a postponed match re-attached to it), the settlement paid them together: each row keeps its own live amount and the
  // last fixture of the matchday carries the difference, so the matchday adds up to the stored figure exactly once.
  const fixturesByDay = new Map<string, Fixture[]>();
  for (const match of ownMatches) {
    const dayId = one(match.matchdays)!.id;
    fixturesByDay.set(dayId, [...(fixturesByDay.get(dayId) ?? []), match]);
  }
  const storedFor = (match: Fixture) => {
    const siblings = fixturesByDay.get(one(match.matchdays)!.id) ?? [match];
    const stored = settledPrimes.get(one(match.matchdays)!.id);
    if (stored === undefined || siblings.length <= 1) return stored;
    const own = explainedByMatch.get(match.id)!.explained.total;
    if (siblings[siblings.length - 1].id !== match.id) return own;
    return stored - siblings.slice(0, -1).reduce((sum, item) => sum + explainedByMatch.get(item.id)!.explained.total, 0);
  };

  const rows: MatchRow[] = ownMatches.map((match) => {
    const { goalsFor, goalsAgainst, input, explained } = explainedByMatch.get(match.id)!;
    // Settled matchday: show what the settlement actually paid, not a recomputation with today's barème. The breakdown is
    // still rebuilt from the current scale, so a difference is shown as one balancing line and the lines add up to the total.
    const stored = storedFor(match);
    const lines = stored === undefined || stored === explained.total ? explained.lines : [...explained.lines, { key: "settled-scale", label: "Écart barème du règlement", amount: stored - explained.total }];
    return {
      day: one(match.matchdays)!.number, kickoff: match.kickoff_at, homeId: match.home_club_id, awayId: match.away_club_id, matchHref: `/ligue-1?${new URLSearchParams({ season: one(match.matchdays)!.season_id, day: one(match.matchdays)!.id, view: "results", match: match.id })}`, home: shorts.get(match.home_club_id) ?? "—", away: shorts.get(match.away_club_id) ?? "—", homeScore: match.home_score!, awayScore: match.away_score!,
      result: (goalsFor > goalsAgainst ? "win" : goalsFor < goalsAgainst ? "loss" : "draw") as MatchRow["result"], minutes: input.minutesPlayed, started: input.started, substitutedOut: (input.substitutionsOut ?? 0) > 0, played: input.minutesPlayed > 0,
      goals: input.goals, assists: input.assists, yellow: input.yellowCards, red: input.redCards, ownGoals: input.ownGoals,
      total: stored ?? explained.total, lines, settled: stored !== undefined,
    };
  }).sort((a, b) => b.day - a.day);

  const marketRows = (history ?? []).filter((row) => row.value_kind === "marketfoot_value");
  const mercato = marketRows.filter((row) => row.reason === "mercado_demand").map((row) => ({ at: row.created_at as string, delta: Number(row.next_value) - Number(row.previous_value) }));
  const owner = (owned as { data: { acquired_value: number | string; acquired_at: string } | null }).data;
  const initialValue = marketRows.length ? Number(marketRows[0].previous_value) : Number(player.marketfoot_value);
  const value = Number(player.marketfoot_value);
  const lastFive = [...ownMatches].slice(-5).map((match) => {
    const isHome = match.home_club_id === clubId;
    const goalsFor = (isHome ? match.home_score : match.away_score)!;
    const goalsAgainst = (isHome ? match.away_score : match.home_score)!;
    return goalsFor > goalsAgainst ? "V" : goalsFor < goalsAgainst ? "D" : "N";
  }) as ("V" | "N" | "D")[];
  const count = (list: { created_at?: string; updated_at?: string }[] | null, from?: string) => (list ?? []).filter((item) => !from || String(item.created_at ?? item.updated_at) >= from).length;
  const buys = count(boughtDirect) + count(boughtOrders);
  const sells = count(soldDirect) + count(soldOrders);

  // Value at each opened matchday's close = the last change recorded before it; the running matchday shows today's value.
  const now = Date.now();
  const valueAt = (time: number) => {
    let current = initialValue;
    for (const row of marketRows) { if (new Date(row.created_at).getTime() <= time) current = Number(row.next_value); else break; }
    return current;
  };
  const points = (seasonDays ?? []).filter((day) => day.opens_at && new Date(day.opens_at).getTime() <= now).map((day) => {
    const close = day.closes_at ? new Date(day.closes_at).getTime() : now;
    return { day: day.number as number, time: Math.min(close, now), value: close >= now ? value : valueAt(close) };
  });
  // Purchase position on that axis: before the first point = 0, otherwise interpolated in time between two points.
  const chartIndex = (iso: string) => {
    const time = new Date(iso).getTime();
    if (!points.length || time <= points[0].time) return 0;
    for (let i = 1; i < points.length; i++) if (time <= points[i].time) return i - 1 + (time - points[i - 1].time) / Math.max(1, points[i].time - points[i - 1].time);
    return points.length - 1;
  };
  const marketMoves = new Set(marketReasons);

  return {
    id: player.id, firstName: player.first_name ?? "", lastName: player.last_name, position: player.position, club: { id: clubId, name: club?.name ?? "", short: clubCode(club?.name), code: clubCode(club?.name) },
    value, initialValue, changePct: initialValue ? ((value - initialValue) / initialValue) * 100 : 0, form: lastFive, squads: squadCounts.get(playerId) ? { holders: squadCounts.get(playerId)!.squads, starters: squadCounts.get(playerId)!.starters } : null,
    owned: owner ? { acquiredValue: Number(owner.acquired_value), acquiredAt: owner.acquired_at, chartIndex: chartIndex(owner.acquired_at) } : null,
    active: player.is_active !== false,
    primes: rows.reduce((sum, row) => sum + row.total, 0),
    primesSincePurchase: owner ? rows.filter((row) => row.kickoff >= owner.acquired_at).reduce((sum, row) => sum + row.total, 0) : 0,
    marketTotal: marketRows.filter((row) => marketMoves.has(String(row.reason))).reduce((sum, row) => sum + Number(row.next_value) - Number(row.previous_value), 0),
    mercatoSincePurchase: owner ? mercato.filter((item) => item.at >= owner.acquired_at).reduce((sum, item) => sum + item.delta, 0) : 0,
    mercatoTotal: mercato.reduce((sum, item) => sum + item.delta, 0), mercatoLast: mercato.length ? mercato[mercato.length - 1].delta : 0,
    perf: {
      played: rows.filter((row) => row.played).length, started: rows.filter((row) => row.started && row.played).length, notPlayed: rows.filter((row) => !row.played).length,
      goals: rows.reduce((sum, row) => sum + row.goals, 0), penalties: (stats ?? []).reduce((sum, stat) => sum + stat.penalties_scored, 0),
      penaltiesMissed: (stats ?? []).reduce((sum, stat) => sum + (stat.penalties_missed ?? 0), 0), ownGoals: rows.reduce((sum, row) => sum + row.ownGoals, 0), assists: rows.reduce((sum, row) => sum + row.assists, 0),
      yellow: rows.reduce((sum, row) => sum + row.yellow, 0), red: rows.reduce((sum, row) => sum + row.red, 0),
    },
    market: { buys, sells, todayBuys: count(boughtDirect, since) + count(boughtOrders, since), todaySells: count(soldDirect, since) + count(soldOrders, since) },
    matchdayValues: points.map((point) => ({ day: point.day, value: point.value })),
    chart: [...rows].sort((a, b) => a.day - b.day).map((row) => ({ day: row.day, amount: row.total })),
    valueSeries: marketRows.length
      ? [{ at: String(marketRows[0].created_at), value: initialValue, reason: "initial" }, ...marketRows.map((row) => ({ at: String(row.created_at), value: Number(row.next_value), reason: String(row.reason) }))]
      : [{ at: new Date().toISOString(), value, reason: "initial" }],
    rows,
  };
}

type HistoryRow = { reason: string; value_kind: string; previous_value: number | string; next_value: number | string; created_at: string; matchday_id: string | null; settlement_id: string | null };

/**
 * The player's own prime per matchday as stored by the settlement (C12): the real_value delta written by
 * commit_matchday_settlement (reason 'matchday_settlement') for a settlement that is still 'completed'.
 * This is the player-level prime (starter flag from the match, no captain), the same figure as the catalogue's
 * "Dernière Prime"; settlement_player_effects.normal_effect is per gamer snapshot and follows that gamer's
 * starter choice, so it is not the player's own prime. Only caveat: the stored delta is floored at a real value of 0.
 */
async function storedPrimes(history: HistoryRow[]) {
  const rows = history.filter((row) => row.value_kind === "real_value" && row.reason === "matchday_settlement" && row.settlement_id && row.matchday_id);
  const byDay = new Map<string, number>();
  if (!rows.length) return byDay;
  const { data: settlements } = await createSupabaseAdminClient().from("matchday_settlements").select("id").in("id", [...new Set(rows.map((row) => row.settlement_id!))]).eq("status", "completed");
  const completed = new Set((settlements ?? []).map((item) => item.id as string));
  // History is in chronological order: the latest completed settlement of a matchday wins.
  for (const row of rows) if (completed.has(row.settlement_id!)) byDay.set(row.matchday_id!, Number(row.next_value) - Number(row.previous_value));
  return byDay;
}

/** Chronological ledger of everything that moved a player's value: purchases, sales, Mercato demand and primes. */
export async function getPlayerActivity(playerId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(playerId)) return null;
  const db = createSupabaseAdminClient();
  const { data: player } = await db.from("players").select("id,first_name,last_name,club_id,clubs(name,short_name)").eq("id", playerId).maybeSingle();
  if (!player) return null;
  const { data: history } = await db.from("player_value_history").select("id,value_kind,reason,previous_value,next_value,created_at,settlement_id,matchdays(number)").eq("player_id", playerId).order("created_at", { ascending: false }).limit(500);
  // A settlement writes its prime on both values: show the MarketFoot one. Settlements older than that rule only have the real value.
  const onMarketValue = new Set((history ?? []).filter((row) => row.value_kind === "marketfoot_value" && row.settlement_id).map((row) => row.settlement_id));
  const events: ActivityEvent[] = [];
  for (const row of history ?? []) {
    const kind = row.reason === "direct_purchase" ? "achat" : row.reason === "direct_sale" ? "vente" : row.reason === "mercado_demand" ? "mercato" : row.reason === "matchday_settlement" || row.reason === "settlement_reversal" ? "primes" : null;
    if (!kind || (row.value_kind === "real_value") !== (kind === "primes" && !onMarketValue.has(row.settlement_id))) continue;
    const day = one(row.matchdays as { number: number } | { number: number }[] | null)?.number;
    const label = kind === "achat" ? "Achat" : kind === "vente" ? "Vente" : kind === "mercato" ? "Mercato" : row.reason === "settlement_reversal" ? `Annulation primes${day ? ` J${day}` : ""}` : `Primes${day ? ` J${day}` : ""}`;
    events.push({ id: row.id, at: row.created_at, kind, label, impact: Number(row.next_value) - Number(row.previous_value), value: Number(row.next_value) });
  }
  const club = one(player.clubs);
  return { id: player.id as string, firstName: (player.first_name ?? "") as string, lastName: player.last_name as string, clubId: player.club_id as string, clubName: club?.name ?? "", clubShort: clubCode(club?.name), events };
}
