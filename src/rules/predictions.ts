import { getRulesSettings } from "./settings";
import { distributeEarnings } from "./earnings";

export type PredictionChoice = "1" | "N" | "2";
export type PredictionEarnings = { resultPct: number; averagePct: number; x: number; rawG: number; earnings: number; budgetDelta: number; lockedAccountDelta: number };

/** End-of-match result: 1 = home win, N = draw, 2 = away win (PRD §12.1). */
export function getMatchOutcome(homeScore: number, awayScore: number): PredictionChoice {
  return homeScore === awayScore ? "N" : homeScore > awayScore ? "1" : "2";
}

/** PRD §12.2. Forgotten predictions are counted as wrong because they stay in the denominator. */
export function calculateGamerResultPct(correct: number, eligible: number): number {
  if (!Number.isInteger(correct) || !Number.isInteger(eligible) || correct < 0 || eligible <= 0 || correct > eligible) throw new Error("Résultat de pronostics invalide.");
  return (correct / eligible) * 100;
}

/** Provisional population (PRD §24 item 11): every gamer with a frozen squad for the matchday. */
export function calculateMatchdayAveragePct(results: number[]): number {
  if (!results.length) throw new Error("Aucun joueur éligible pour calculer la moyenne.");
  return results.reduce((sum, value) => sum + value, 0) / results.length;
}

/**
 * Client, 29 Nov (Figma "Barèmes – Général"): a flat reward for each correct prediction, never negative, split with its own
 * Budget share. Result % and the matchday average are still returned (rankings and the player side show them); `x` is kept
 * for display and `rawG` equals the earnings. The PRD §12.4 curve is no longer used.
 */
export function calculatePredictionEarnings(resultPct: number, averagePct: number, correct: number): PredictionEarnings {
  if (!Number.isInteger(correct) || correct < 0) throw new Error("Nombre de bons pronostics invalide.");
  const { rewardPerCorrect, shareToBudgetPct } = getRulesSettings().predictions;
  const earnings = Math.round(correct * rewardPerCorrect) + 0;
  const { budget, lockedAccount } = distributeEarnings(earnings, shareToBudgetPct);
  return { resultPct, averagePct, x: resultPct - averagePct, rawG: earnings, earnings, budgetDelta: budget, lockedAccountDelta: lockedAccount };
}
