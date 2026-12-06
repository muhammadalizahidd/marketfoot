import { getRulesSettings, type bonusIds } from "./settings";

type BonusId = (typeof bonusIds)[number];
import { distributeEarnings } from "./earnings";
import { moneyRatio } from "./money";

/** One of the gamer's line-up players for the settled matchday, with the official facts of his match. */
export type BonusPlayer = {
  position: "GK" | "DF" | "MF" | "FW";
  isStarter: boolean;
  played: boolean;
  /** Real-life starter (not on the bench at kick-off). */
  startedMatch: boolean;
  goals: number; assists: number; penaltiesScored: number; saves: number;
  teamGoalsFor: number; teamGoalsAgainst: number;
  postponed: boolean;
  /** Kick-off of his match (ISO), for "Prime time". */
  kickoffAt?: string;
  /** Bought by this gamer at the last Mercato, for "Here we go". */
  boughtAtLastMercato?: boolean;
};

/** The Sunday-evening Ligue 1 match: a Sunday kick-off at 19:00 or later, Paris time (usually 20:45). */
export function isSundayNightKickoff(iso: string): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const weekday = parts.find((p) => p.type === "weekday")?.value;
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  return weekday === "Sun" && hour >= 19;
}

/**
 * Does the chosen bonus come true? Client list of 6 Dec 2026. Only the gamer's starters ("titulaires" of his line-up) count,
 * and postponed matches never trigger a bonus.
 * - football-champagne: at least 4 goals scored by all the starters together
 * - caviar-en-stock: at least 3 assists given by all the starters together
 * - la-chatte-a-dede: a starter scores a penalty
 * - here-we-go: a starter bought at the last Mercato scores
 * - sorti-du-frigo: a starter comes off the bench in his real match and scores
 * - prime-time: a starter scores in the Sunday-evening match
 * - draps-propres: the starting goalkeeper concedes no goal and makes at least 4 saves
 * - cholismo: at least 2 starters win their match 1-0
 */
export function isBonusSuccessful(bonus: BonusId | string, lineup: BonusPlayer[]): boolean {
  const starters = lineup.filter((player) => player.isStarter && !player.postponed);
  const total = (pick: (p: BonusPlayer) => number) => starters.reduce((sum, p) => sum + pick(p), 0);
  switch (bonus) {
    case "football-champagne": return total((p) => p.goals) >= 4;
    case "caviar-en-stock": return total((p) => p.assists) >= 3;
    case "la-chatte-a-dede": return starters.some((p) => p.penaltiesScored >= 1);
    case "here-we-go": return starters.some((p) => p.boughtAtLastMercato === true && p.goals >= 1);
    case "sorti-du-frigo": return starters.some((p) => p.played && !p.startedMatch && p.goals >= 1);
    case "prime-time": return starters.some((p) => p.goals >= 1 && !!p.kickoffAt && isSundayNightKickoff(p.kickoffAt));
    case "draps-propres": return starters.some((p) => p.position === "GK" && p.played && p.teamGoalsAgainst === 0 && p.saves >= 4);
    case "cholismo": return starters.filter((p) => p.played && p.teamGoalsFor === 1 && p.teamGoalsAgainst === 0).length >= 2;
    default: return false; // retired bonuses (turpin, clean-sheets, fergie-time) no longer pay
  }
}

/** PRD §6.4 / §11.8: a successful bonus adds the Barèmes share (default 10 %) of the starters' total primes; never negative. */
export function calculateBonusAmount(startersTotalPrimes: number): number {
  const pct = getRulesSettings().bonus.gainPct;
  if (startersTotalPrimes <= 0 || pct <= 0) return 0;
  try { return moneyRatio(startersTotalPrimes, Math.round(pct * 100), 10_000); } catch { return Math.floor((startersTotalPrimes * pct) / 100); }
}

export type BonusEffectRow = { gamerId: string; gamerEffect: number; budgetDelta: number; lockedAccountDelta: number; bonusAdjustment?: number; calculation: Record<string, unknown> };

/**
 * Folds a successful bonus into the gamer's largest starter effect so every settlement row stays balanced
 * (budget + locked = gamer effect) and rollbacks reverse it with the rest. Returns the amount credited.
 */
export function foldBonusIntoEffects<T extends BonusEffectRow>(effects: T[], gamerId: string, bonusId: string, succeeded: boolean): number {
  const starters = effects.filter((effect) => effect.gamerId === gamerId && effect.calculation.isStarter === true);
  const amount = succeeded ? calculateBonusAmount(starters.reduce((sum, effect) => sum + effect.gamerEffect, 0)) : 0;
  if (amount <= 0 || !starters.length) return 0;
  const target = [...starters].sort((a, b) => Math.abs(b.gamerEffect) - Math.abs(a.gamerEffect))[0];
  const split = distributeEarnings(amount);
  target.gamerEffect += amount; target.budgetDelta += split.budget; target.lockedAccountDelta += split.lockedAccount;
  target.bonusAdjustment = (target.bonusAdjustment ?? 0) + amount;
  target.calculation = { ...target.calculation, bonus: bonusId, bonusAmount: amount };
  return amount;
}
