import { applyCaptainMultiplier, distributeEarnings, explainPlayerMatchEffect, type PlayerMatchInput } from "./earnings";
import { getRulesSettings } from "./settings";
import type { PlayerPosition } from "./types";

export type SettlementSnapshot = { snapshotId: string; gamerId: string; playerId: string; position: PlayerPosition; isStarter: boolean; isCaptain: boolean; clubId: string };
export type OfficialMatchContext = { isPostponed: boolean; goalsConceded?: number; teamResult?: "home_win" | "away_win" | "home_draw" | "away_draw" | "home_loss" | "away_loss" };
export type PlayerSettlementResult = { normalEffect: number; captainAdjustment: number; gamerEffect: number; budgetDelta: number; lockedAccountDelta: number; calculation: Record<string, number | boolean | string | null> };

/** PRD §11.4 team-result barème, read live from the active settings. */
export const teamResultEffects = {
  get home_win() { return getRulesSettings().teamResult.home_win; },
  get away_win() { return getRulesSettings().teamResult.away_win; },
  get home_draw() { return getRulesSettings().teamResult.home_draw; },
  get away_draw() { return getRulesSettings().teamResult.away_draw; },
  get home_loss() { return getRulesSettings().teamResult.home_loss; },
  get away_loss() { return getRulesSettings().teamResult.away_loss; },
} as Record<NonNullable<OfficialMatchContext["teamResult"]>, number>;

/**
 * Deterministic v3.2.0 settlement calculation. A postponed fixture is deferred:
 * it produces no original-matchday payout and remains visible for later settlement.
 */
export function calculateSettlementEffect(snapshot: SettlementSnapshot, input: PlayerMatchInput | null, match: OfficialMatchContext): PlayerSettlementResult | null {
  if (match.isPostponed) return null;
  const source: PlayerMatchInput = input ?? { started: false, minutesPlayed: 0, goals: 0, assists: 0, ownGoals: 0, yellowCards: 0, redCards: 0, penaltiesScored: 0, penaltiesMissed: 0, penaltiesSaved: 0, saves: 0, substitutionsOut: 0, goalsConceded: match.goalsConceded };
  // Client, 29 Nov: one scale for everybody, weighted by minutes played (the old starter / substitute columns are gone).
  // Starters feed the Budget; substitutes' primes stay "Bench primes" (no money, see below).
  const explained = explainPlayerMatchEffect(snapshot.position, { ...source, goalsConceded: match.goalsConceded }, match.teamResult);
  const teamEffect = explained.lines.find((line) => line.key === "team")?.amount ?? 0;
  const normalEffect = explained.total - teamEffect;
  const effectWithTeam = explained.total;
  const gamerEffect = snapshot.isCaptain ? applyCaptainMultiplier(effectWithTeam) : effectWithTeam;
  const captainAdjustment = gamerEffect - effectWithTeam;
  // PRD §11.1 / §6: only starters feed the Budget. A bench player's prime is kept as gamerEffect
  // (Bench ranking, squad value tally) but moves no money: budget and blocked account stay at 0.
  const bench = !snapshot.isStarter;
  const distribution = bench ? { budget: 0, lockedAccount: 0 } : distributeEarnings(gamerEffect);
  return { normalEffect: effectWithTeam, captainAdjustment, gamerEffect, budgetDelta: distribution.budget, lockedAccountDelta: distribution.lockedAccount, calculation: { isStarter: snapshot.isStarter, isCaptain: snapshot.isCaptain, bench, playerEffect: normalEffect, teamEffect, goalsConceded: match.goalsConceded ?? null, postponed: false } };
}

/**
 * A player's MarketFoot value after a matchday (client, 16 Dec): his base prime is added, whoever owns him, without the
 * captain's share or the bonus. The floor stops a fall; a value already below it is not lifted. Mirrors commit_matchday_settlement.
 */
export function applyPrimeToValue(before: number, basePrime: number, floor = getRulesSettings().market.valueFloor): number {
  return Math.max(Math.min(floor, before), before + basePrime);
}

/** Result of a fixture from one club's point of view, used by the settlement barème (home/away matter). */
export function teamResultOf(isHome: boolean, goalsFor: number, goalsAgainst: number): NonNullable<OfficialMatchContext["teamResult"]> {
  if (goalsFor === goalsAgainst) return isHome ? "home_draw" : "away_draw";
  if (goalsFor > goalsAgainst) return isHome ? "home_win" : "away_win";
  return isHome ? "home_loss" : "away_loss";
}
