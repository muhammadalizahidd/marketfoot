import { ensureRulesSettings } from "@/services/rules-settings";
import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { applyPrimeToValue, calculateGamerResultPct, calculateMatchdayAveragePct, calculatePredictionEarnings, calculateSettlementEffect, getMatchOutcome, type PlayerMatchInput, type SettlementSnapshot } from "@/rules";
import { moneySum } from "@/rules/money";
import { one } from "@/lib/supabase/relation";
import { foldBonusIntoEffects, getRulesSettings, isBonusSuccessful, type BonusPlayer } from "@/rules";

type ReviewEffect = { bonusAdjustment?: number; snapshotId: string; gamerId: string; playerId: string; normalEffect: number; captainAdjustment: number; gamerEffect: number; budgetDelta: number; lockedAccountDelta: number; calculation: Record<string, number | boolean | string | null>; playerName: string; squadName: string };
type PredictionEffect = { gamerId: string; squadName: string; eligible: number; correct: number; resultPct: number; averagePct: number; x: number; rawG: number; earnings: number; budgetDelta: number; lockedAccountDelta: number };
type BonusEffect = { playId: string; gamerId: string; squadName: string; bonusId: string; succeeded: boolean; amount: number };
/** One manager's matchday, laid out like the client's own check: earnings = budget change, total = 19 players + budget. */
type ManagerSummary = { gamerId: string; squadName: string; starters: number; bonus: number; predictions: number; earnings: number; budgetBefore: number; budgetAfter: number; blockedAfter: number; squadBefore: number; squadAfter: number; totalBefore: number; totalAfter: number };
type Review = { managers: ManagerSummary[]; bonuses: BonusEffect[]; settlementId: string; matchdayId: string; effects: ReviewEffect[]; predictions: PredictionEffect[]; playerValues: {playerId:string; normalEffect:number}[]; deferredPlayers: number; totals: { gross: number; budget: number; locked: number; bench: number } };

function teamResult(homeScore: number, awayScore: number, isHome: boolean) {
  if (homeScore === awayScore) return isHome ? "home_draw" as const : "away_draw" as const;
  const won = isHome ? homeScore > awayScore : awayScore > homeScore;
  return won ? (isHome ? "home_win" as const : "away_win" as const) : (isHome ? "home_loss" as const : "away_loss" as const);
}

/** PRD §12: eligible = non-postponed matches; a forgotten prediction is wrong; the average covers every gamer with a frozen squad (provisional policy). */
export function buildPredictionEffects(matches: { id: string; home_score: number | null; away_score: number | null; is_postponed: boolean }[], predictions: { gamer_id: string; match_id: string; choice: string }[], gamers: { gamerId: string; squadName: string }[]): PredictionEffect[] {
  const eligible = matches.filter((match) => !match.is_postponed && match.home_score !== null && match.away_score !== null);
  if (!eligible.length || !gamers.length) return [];
  const outcomes = new Map(eligible.map((match) => [match.id, getMatchOutcome(match.home_score!, match.away_score!)]));
  const correctByGamer = new Map<string, number>();
  for (const prediction of predictions) if (outcomes.get(prediction.match_id) === prediction.choice) correctByGamer.set(prediction.gamer_id, (correctByGamer.get(prediction.gamer_id) ?? 0) + 1);
  const results = gamers.map((gamer) => ({ ...gamer, correct: correctByGamer.get(gamer.gamerId) ?? 0 }));
  const percents = results.map((result) => calculateGamerResultPct(result.correct, eligible.length));
  const average = calculateMatchdayAveragePct(percents);
  return results.map((result, index) => ({ gamerId: result.gamerId, squadName: result.squadName, eligible: eligible.length, correct: result.correct, ...calculatePredictionEarnings(percents[index], average, result.correct) }));
}

/**
 * "Here we go": the players each squad bought at the last Mercato before this matchday's settlement, as "squadId:playerId".
 * The last Mercato is the latest completed run attached to this matchday or an earlier one of the same season; its
 * purchases are that matchday's executed Mercato orders.
 */
async function lastMercatoPurchases(admin: ReturnType<typeof createSupabaseAdminClient>, matchdayId: string): Promise<Set<string>> {
  const { data: day } = await admin.from("matchdays").select("season_id,number").eq("id", matchdayId).single();
  if (!day) return new Set();
  const { data: runs } = await admin.from("mercado_runs").select("matchday_id,matchdays!inner(season_id,number)").eq("status", "completed").eq("matchdays.season_id", day.season_id).lte("matchdays.number", day.number);
  const latest = (runs ?? []).map((run) => ({ matchdayId: run.matchday_id, number: one(run.matchdays)?.number ?? 0 })).sort((a, b) => b.number - a.number)[0];
  if (!latest) return new Set();
  const { data: orders } = await admin.from("mercado_orders").select("squad_id,bought_player_id").eq("matchday_id", latest.matchdayId).eq("status", "executed");
  return new Set((orders ?? []).map((order) => `${order.squad_id}:${order.bought_player_id}`));
}

export async function buildSettlementReview(settlementId: string): Promise<Review> {
  await ensureRulesSettings();
  const admin = createSupabaseAdminClient();
  const { data: settlement, error: settlementError } = await admin.from("matchday_settlements").select("id,matchday_id,status").eq("id", settlementId).single();
  if (settlementError || !settlement) throw new Error("Règlement introuvable.");
  if (settlement.status !== "pending") throw new Error("Ce règlement ne peut plus être exécuté.");
  const [{ data: snapshots }, { data: matches }] = await Promise.all([
    admin.from("matchday_squad_snapshots").select("id,gamer_id,squad_id,player_id,club_id,position,is_starter,is_captain,squads(name),players(first_name,last_name)").eq("matchday_id", settlement.matchday_id),
    admin.from("matches").select("id,home_club_id,away_club_id,home_score,away_score,is_postponed,kickoff_at").eq("matchday_id", settlement.matchday_id),
  ]);
  if (!snapshots?.length) throw new Error("Aucun instantané d’équipe n’existe. Fermez d’abord la journée.");
  const playableMatches = (matches ?? []).filter((match) => !match.is_postponed);
  if (playableMatches.some((match) => match.home_score === null || match.away_score === null)) throw new Error("Tous les résultats non reportés doivent être renseignés avant le règlement.");
  const matchIds = (matches ?? []).map((match) => match.id);
  const { data: stats } = matchIds.length ? await admin.from("player_match_stats").select("match_id,player_id,started,minutes_played,goals,assists,own_goals,yellow_cards,red_cards,penalties_scored,penalties_missed,penalties_saved,saves,substitutions_out,substitutions_in,stoppage_time_goals").in("match_id", matchIds) : { data: [] };
  const statsByPlayer = new Map((stats ?? []).map((stat) => [stat.player_id, stat]));
  const effects: ReviewEffect[] = []; let deferredPlayers = 0;
  const playerValues = new Map<string,{playerId:string;normalEffect:number}>();
  for (const source of snapshots) {
    const snapshot: SettlementSnapshot = { snapshotId: source.id, gamerId: source.gamer_id, playerId: source.player_id, clubId: source.club_id, position: source.position, isStarter: source.is_starter, isCaptain: source.is_captain };
    const match = (matches ?? []).find((item) => item.home_club_id === source.club_id || item.away_club_id === source.club_id);
    if (!match) continue;
    const isHome = match.home_club_id === source.club_id;
    const input: PlayerMatchInput | null = statsByPlayer.has(source.player_id) ? (() => { const stat = statsByPlayer.get(source.player_id)!; return { started: stat.started, minutesPlayed: stat.minutes_played, goals: stat.goals, assists: stat.assists, ownGoals: stat.own_goals, yellowCards: stat.yellow_cards, redCards: stat.red_cards, penaltiesScored: stat.penalties_scored, penaltiesMissed: stat.penalties_missed, penaltiesSaved: stat.penalties_saved, saves: stat.saves, substitutionsOut: stat.substitutions_out }; })() : null;
    const result = calculateSettlementEffect(snapshot, input, { isPostponed: match.is_postponed, goalsConceded: isHome ? match.away_score ?? undefined : match.home_score ?? undefined, teamResult: match.home_score === null || match.away_score === null ? undefined : teamResult(match.home_score, match.away_score, isHome) });
    if (!result) { deferredPlayers += 1; continue; }
    effects.push({ ...result, snapshotId: source.id, gamerId: source.gamer_id, playerId: source.player_id, playerName: `${one(source.players)?.first_name ?? ""} ${one(source.players)?.last_name ?? ""}`.trim(), squadName: one(source.squads)?.name ?? "Équipe" });
  }
  // Real values: every player of a club that played moves, owned or not, and whatever gamers picked as starters or
  // captain (the owned-only loop above left unowned players' values untouched). A postponed match moves nobody.
  const playedClubs = [...new Set(playableMatches.flatMap((match) => [match.home_club_id, match.away_club_id]))];
  const statPlayerIds = [...statsByPlayer.keys()];
  const [{ data: clubPlayers }, { data: statPlayers }] = await Promise.all([
    playedClubs.length ? admin.from("players").select("id,club_id,position").in("club_id", playedClubs).eq("is_active", true) : Promise.resolve({ data: [] as { id: string; club_id: string; position: string }[] }),
    statPlayerIds.length ? admin.from("players").select("id,club_id,position").in("id", statPlayerIds) : Promise.resolve({ data: [] as { id: string; club_id: string; position: string }[] }),
  ]);
  const matchById = new Map((matches ?? []).map((match) => [match.id, match]));
  for (const player of new Map([...(clubPlayers ?? []), ...(statPlayers ?? [])].map((p) => [p.id, p])).values()) {
    const stat = statsByPlayer.get(player.id);
    // A player on a match sheet counts for that match even if his club changed since; otherwise his club's match.
    const match = (stat ? matchById.get(stat.match_id) : undefined) ?? playableMatches.find((item) => item.home_club_id === player.club_id || item.away_club_id === player.club_id);
    if (!match || match.is_postponed || match.home_score === null || match.away_score === null) continue;
    const isHome = match.home_club_id === player.club_id;
    const input: PlayerMatchInput | null = stat ? { started: stat.started, minutesPlayed: stat.minutes_played, goals: stat.goals, assists: stat.assists, ownGoals: stat.own_goals, yellowCards: stat.yellow_cards, redCards: stat.red_cards, penaltiesScored: stat.penalties_scored, penaltiesMissed: stat.penalties_missed, penaltiesSaved: stat.penalties_saved, saves: stat.saves, substitutionsOut: stat.substitutions_out } : null;
    const official = calculateSettlementEffect(
      { snapshotId: "", gamerId: "", playerId: player.id, clubId: player.club_id, position: player.position as SettlementSnapshot["position"], isStarter: input?.started ?? false, isCaptain: false },
      input,
      { isPostponed: false, goalsConceded: isHome ? match.away_score : match.home_score, teamResult: teamResult(match.home_score, match.away_score, isHome) },
    );
    if (official) playerValues.set(player.id, { playerId: player.id, normalEffect: official.normalEffect });
  }
  const { data: predictionRows } = matchIds.length ? await admin.from("predictions").select("gamer_id,match_id,choice").in("match_id", matchIds) : { data: [] };
  const gamers = [...new Map(snapshots.map((source) => [source.gamer_id, { gamerId: source.gamer_id, squadName: one(source.squads)?.name ?? "Équipe" }])).values()];
  const predictionEffects = buildPredictionEffects(matches ?? [], predictionRows ?? [], gamers);
  // Bonus (PRD §6.4): +gainPct of the starters' primes when the chosen event happened. The amount is folded into the gamer's
  // largest starter effect so every starter row stays balanced (budget + locked = gamer effect) and rollbacks reverse it.
  // Bench rows never receive it (they move no money, PRD §11.1).
  const { data: plays } = await admin.from("bonus_plays").select("id,squad_id,bonus_id").eq("matchday_id", settlement.matchday_id);
  const enabledBonuses = new Set(getRulesSettings().bonus.list.filter((item) => item.enabled).map((item) => item.id));
  const gamerOfSquad = new Map(snapshots.map((source) => [source.squad_id, { gamerId: source.gamer_id, squadName: one(source.squads)?.name ?? "Équipe" }]));
  const boughtAtLastMercato = await lastMercatoPurchases(admin, settlement.matchday_id);
  const bonuses: BonusEffect[] = [];
  for (const play of plays ?? []) {
    const owner = gamerOfSquad.get(play.squad_id);
    if (!owner || !enabledBonuses.has(play.bonus_id as never)) continue;
    const lineup: BonusPlayer[] = snapshots.filter((source) => source.gamer_id === owner.gamerId).flatMap((source) => {
      const match = (matches ?? []).find((item) => item.home_club_id === source.club_id || item.away_club_id === source.club_id);
      if (!match) return [];
      const stat = statsByPlayer.get(source.player_id);
      const home = match.home_club_id === source.club_id;
      return [{ position: source.position, isStarter: source.is_starter, played: (stat?.minutes_played ?? 0) > 0, startedMatch: stat?.started ?? false, goals: stat?.goals ?? 0, assists: stat?.assists ?? 0, penaltiesScored: stat?.penalties_scored ?? 0, saves: stat?.saves ?? 0, teamGoalsFor: (home ? match.home_score : match.away_score) ?? 0, teamGoalsAgainst: (home ? match.away_score : match.home_score) ?? 0, postponed: match.is_postponed, kickoffAt: match.kickoff_at, boughtAtLastMercato: boughtAtLastMercato.has(`${play.squad_id}:${source.player_id}`) }];
    });
    const succeeded = isBonusSuccessful(play.bonus_id as never, lineup);
    const amount = foldBonusIntoEffects(effects, owner.gamerId, play.bonus_id, succeeded);
    bonuses.push({ playId: play.id, gamerId: owner.gamerId, squadName: owner.squadName, bonusId: play.bonus_id, succeeded, amount });
  }
  // PRD §11.1: only starter rows move money. Bench rows (calculation.bench) carry their prime in gamerEffect
  // with budget = locked = 0, so the financial gross counts starters only and bench primes are tallied apart.
  const totals = effects.reduce((total, effect) => {
    const bench = effect.calculation.bench === true;
    return { gross: total.gross + (bench ? 0 : effect.gamerEffect), budget: total.budget + effect.budgetDelta, locked: total.locked + effect.lockedAccountDelta, bench: total.bench + (bench ? effect.gamerEffect : 0) };
  }, { gross: 0, budget: 0, locked: 0, bench: 0 });
  const managers = await summariseManagers(admin, gamers, snapshots, effects, predictionEffects, bonuses, playerValues);
  return { managers, bonuses, settlementId, matchdayId: settlement.matchday_id, effects, predictions: predictionEffects, playerValues:[...playerValues.values()], deferredPlayers, totals };
}

async function summariseManagers(admin: ReturnType<typeof createSupabaseAdminClient>, gamers: { gamerId: string; squadName: string }[], snapshots: { gamer_id: string; player_id: string }[], effects: ReviewEffect[], predictions: PredictionEffect[], bonuses: BonusEffect[], primes: Map<string, { normalEffect: number }>): Promise<ManagerSummary[]> {
  const [{ data: finances }, { data: players }] = await Promise.all([
    admin.from("gamer_finances").select("gamer_id,budget,blocked_account").in("gamer_id", gamers.map((gamer) => gamer.gamerId)),
    admin.from("players").select("id,marketfoot_value").in("id", [...new Set(snapshots.map((row) => row.player_id))]),
  ]);
  const values = new Map((players ?? []).map((player) => [player.id as string, Number(player.marketfoot_value)]));
  const add = <T,>(list: T[], pick: (item: T) => number) => moneySum(0, ...list.map(pick));
  return gamers.map(({ gamerId, squadName }) => {
    const finance = finances?.find((row) => row.gamer_id === gamerId);
    const paid = effects.filter((effect) => effect.gamerId === gamerId && effect.calculation.bench !== true);
    const predicted = predictions.filter((item) => item.gamerId === gamerId);
    const squad = snapshots.filter((row) => row.gamer_id === gamerId).map((row) => row.player_id);
    const bonus = add(bonuses.filter((item) => item.gamerId === gamerId), (item) => item.amount);
    const gross = add(paid, (effect) => effect.gamerEffect), predictionGain = add(predicted, (item) => item.earnings);
    const budgetBefore = Number(finance?.budget ?? 0), blockedBefore = Number(finance?.blocked_account ?? 0);
    const budgetAfter = moneySum(budgetBefore, add(paid, (effect) => effect.budgetDelta), add(predicted, (item) => item.budgetDelta));
    const blockedAfter = moneySum(blockedBefore, add(paid, (effect) => effect.lockedAccountDelta), add(predicted, (item) => item.lockedAccountDelta));
    const squadBefore = add(squad, (id) => values.get(id) ?? 0);
    const squadAfter = add(squad, (id) => applyPrimeToValue(values.get(id) ?? 0, primes.get(id)?.normalEffect ?? 0));
    return { gamerId, squadName, starters: moneySum(gross, -bonus), bonus, predictions: predictionGain, earnings: moneySum(gross, predictionGain), budgetBefore, budgetAfter, blockedAfter, squadBefore, squadAfter, totalBefore: moneySum(budgetBefore, blockedBefore, squadBefore), totalAfter: moneySum(budgetAfter, blockedAfter, squadAfter) };
  }).sort((a, b) => b.totalAfter - a.totalAfter);
}

export async function executeSettlement(actorId: string, settlementId: string) {
  await ensureRulesSettings();
  const review = await buildSettlementReview(settlementId);
  const { error } = await createSupabaseAdminClient().rpc("commit_matchday_settlement", { p_actor_id: actorId, p_settlement_id: settlementId, p_effects: {effects:review.effects,playerValues:review.playerValues,predictions:review.predictions} });
  if (error) throw new Error("Le règlement n’a pas pu être validé de façon atomique.");
  for (const bonus of review.bonuses) await createSupabaseAdminClient().from("bonus_plays").update({ succeeded: bonus.succeeded, bonus_amount: bonus.amount }).eq("id", bonus.playId);
  return review;
}

export async function rollbackSettlement(actorId: string, settlementId: string, reason: string) {
  const { error } = await createSupabaseAdminClient().rpc("rollback_matchday_settlement", { p_actor_id: actorId, p_settlement_id: settlementId, p_reason: reason });
  if (error) throw new Error("Le retour arrière du règlement a échoué.");
  const { data: settlement } = await createSupabaseAdminClient().from("matchday_settlements").select("matchday_id").eq("id", settlementId).single();
  if (settlement) await createSupabaseAdminClient().from("bonus_plays").update({ succeeded: null, bonus_amount: null }).eq("matchday_id", settlement.matchday_id);
}
