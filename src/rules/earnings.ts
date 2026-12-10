import { getRulesSettings } from "./settings";
import type { PlayerPosition } from "./types";
import { moneyRatio, moneySum } from "./money";

export type PlayerMatchInput = { started: boolean; minutesPlayed: number; goals: number; assists: number; ownGoals: number; yellowCards: number; redCards: number; penaltiesScored: number; penaltiesMissed: number; penaltiesSaved: number; saves: number; substitutionsOut?: number; goalsConceded?: number };
export type TeamResultKey = "home_win" | "away_win" | "home_draw" | "away_draw" | "home_loss" | "away_loss";

/** Pure validation for entered official match facts. */
export function validatePlayerMatchInput(input: PlayerMatchInput): string | null {
  if (!Number.isInteger(input.minutesPlayed) || input.minutesPlayed < 0 || input.minutesPlayed > 130) return "Minutes de jeu invalides.";
  if (Object.values(input).some((value) => typeof value === "number" && value < 0)) return "Les statistiques ne peuvent pas être négatives.";
  if (input.yellowCards > 2) return "Un joueur ne peut avoir plus de 2 cartons jaunes.";
  if (input.redCards > 1) return "Un joueur ne peut avoir qu’un seul carton rouge.";
  if (!input.started && input.minutesPlayed === 0 && (input.goals || input.assists || input.saves)) return "Un joueur sans minute ne peut pas avoir de statistiques de jeu.";
  return null;
}

/** 10-minute band of the playing-time weighting: 0 = 0'–<10', …, 8 = 80'–<90', 9 = 90' and more. */
export function minuteBand(minutes: number): number {
  return Math.min(9, Math.max(0, Math.floor(minutes / 10)));
}
/** Playing-time multipliers for a number of minutes (client, 29 Nov). "high" (PH) rewards actions, "low" (PB) presence. */
export function playingTimeWeights(minutes: number): { high: number; low: number } {
  const { weighting } = getRulesSettings().primes;
  const band = minuteBand(minutes);
  return { high: weighting.high[band], low: weighting.low[band] };
}

export type EarningLine = { key: string; label: string; amount: number; weight?: number };
const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;
const teamLabels: Record<TeamResultKey, string> = { away_win: "Victoire à l’extérieur", home_win: "Victoire à domicile", away_draw: "Nul à l’extérieur", home_draw: "Nul à domicile", away_loss: "Défaite à l’extérieur", home_loss: "Défaite à domicile" };

/**
 * The barème, itemised (client, 29 Nov, Figma "Barèmes – Primes"). This is the ONLY place the scale is applied: the
 * total of every caller (settlement, match sheet, player-profile breakdown) is the sum of these lines.
 *
 * - PH ("haute"): goal, penalty scored, assist, yellow, red, penalty missed, own goal. PB ("basse"): playing time ("Temps de jeu",
 *   paid to anyone who plays: there is no starter / substitute prime any more), clean sheet, team result.
 *   Not weighted: goals conceded, saves, 3-goal bonus, 8-save bonus (client examples, 6 Dec).
 * - Each line is rounded to the euro (80 000 × 0.7 is not exactly 56 000 in floating point).
 * - A player who did not play gets only the "not played" amount (−200 000 € by default): no team result, no clean sheet.
 * - `teamResult` is the club's result key; its barème amount is weighted like the other PB lines.
 *
 * Examples (client):
 * - FW, 62', 1 goal, home win 1–0 → 80 000×0.7 + 150 000×1.3 + 80 000×0.7 + 20 000×0.7 = 321 000 €.
 * - FW on at 72' (18'), 1 assist, 1 yellow, home win 2–0 → 16 000 + 216 000 − 144 000 + 16 000 + 4 000 = 108 000 €.
 * - DF, 71', home loss 1–4 → 80 000×0.8 − 120 000×0.8 − 4×10 000 = −72 000 €.
 */
export function explainPlayerMatchEffect(position: PlayerPosition, input: PlayerMatchInput, teamResult?: TeamResultKey): { total: number; lines: EarningLine[] } {
  const invalid = validatePlayerMatchInput(input); if (invalid) throw new Error(invalid);
  const settings = getRulesSettings();
  const { primes } = settings;
  if (input.minutesPlayed === 0) {
    const lines = primes.notPlayed ? [{ key: "not-played", label: "Non joué", amount: primes.notPlayed }] : [];
    return { total: primes.notPlayed, lines };
  }
  const w = playingTimeWeights(input.minutesPlayed);
  const lines: EarningLine[] = [];
  const add = (key: string, label: string, base: number, weight = 1) => { const amount = Math.round(base * weight); if (amount !== 0) lines.push({ key, label, amount, ...(weight !== 1 ? { weight } : {}) }); };
  const conceded = input.goalsConceded ?? 0;
  if (teamResult) add("team", teamLabels[teamResult], settings.teamResult[teamResult], w.low);
  add("role", "Temps de jeu", primes.appearance[position], w.low);
  add("clean-sheet", "Clean sheet", input.goalsConceded === 0 ? primes.cleanSheet[position] : 0, w.low);
  add("conceded", `${conceded} but${conceded > 1 ? "s" : ""} encaissé${conceded > 1 ? "s" : ""}`, conceded * primes.conceded[position]);
  add("goals", plural(input.goals, "But", "Buts"), input.goals * primes.goal[position], w.high);
  add("penalties", plural(input.penaltiesScored, "Pénalty réussi", "Pénaltys réussis"), input.penaltiesScored * primes.penaltyScored[position], w.high);
  add("assists", plural(input.assists, "Passe décisive", "Passes décisives"), input.assists * primes.assist[position], w.high);
  add("hat-trick", "Bonus 3 buts", input.goals >= 3 ? primes.hatTrick[position] : 0);
  add("saves", plural(input.saves, "Arrêt", "Arrêts"), input.saves * primes.save[position]);
  add("eight-saves", "Bonus 8 arrêts", input.saves >= 8 ? primes.eightSaves[position] : 0);
  add("yellow", plural(input.yellowCards, "Carton jaune", "Cartons jaunes"), input.yellowCards * primes.yellow[position], w.high);
  add("red", plural(input.redCards, "Carton rouge", "Cartons rouges"), input.redCards * primes.red[position], w.high);
  add("penalties-missed", plural(input.penaltiesMissed, "Pénalty raté", "Pénaltys ratés"), input.penaltiesMissed * primes.penaltyMissed[position], w.high);
  add("own-goals", plural(input.ownGoals, "But contre son camp", "Buts contre son camp"), input.ownGoals * primes.ownGoal[position], w.high);
  return { total: lines.reduce((sum, line) => sum + line.amount, 0), lines };
}

/** The player's own primes for a match (team result excluded), i.e. the sum of {@link explainPlayerMatchEffect} without it. */
export function calculatePlayerMatchEffect(position: PlayerPosition, input: PlayerMatchInput, teamResult?: TeamResultKey): number {
  return explainPlayerMatchEffect(position, input, teamResult).total;
}

export function applyCaptainMultiplier(effect: number): number { return effect * getRulesSettings().captain.multiplier; }

/** Positive earnings are split between the Budget and the Blocked Account; losses hit the Budget only. `sharePct` defaults to the primes share. */
export function distributeEarnings(amount: number, sharePct = getRulesSettings().budget.positiveShareToBudgetPct): { budget: number; lockedAccount: number } {
  const budget = amount >= 0 ? moneyRatio(amount, sharePct, 100) : amount;
  return { budget, lockedAccount: moneySum(amount, -budget) };
}
