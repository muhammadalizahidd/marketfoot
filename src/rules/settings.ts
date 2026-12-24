import { z } from "zod";

import { marketfootRulesConfig } from "./config";

/**
 * Editable rules settings ("Barèmes", PRD v1.3 §23). The defaults below are the PRD v3.2.0 reference values; every
 * figure the PRD marks provisional is stored in `public.rules_settings` and can be changed by an administrator.
 * Rule functions read the active settings through {@link getRulesSettings}; the server loads them before computing.
 */
export const positionKeys = ["GK", "DF", "MF", "FW"] as const;
export const honoursCategories = ["overall", "first_half", "primes", "predictions", "matchday_primes", "matchday_predictions"] as const;
export const honoursBandKeys = ["1", "2", "3", "10", "20", "30", "50", "100"] as const;
/** Client, 6 Dec 2026: eight bonuses. Le Turpin, Clean Sheets and Fergie Time were retired (stored plays keep their old ids). */
export const bonusIds = ["football-champagne", "caviar-en-stock", "la-chatte-a-dede", "here-we-go", "sorti-du-frigo", "prime-time", "draps-propres", "cholismo"] as const;

const money = z.number().finite();
const perPosition = z.object({ GK: money, DF: money, MF: money, FW: money });
const taxStep = z.object({ throughMatchday: z.number().int().min(1).max(40), rate: z.number().min(0).max(1) });
const weekday = z.number().int().min(0).max(6);
const time = z.string().regex(/^\d{2}:\d{2}$/);

export const rulesSettingsSchema = z.object({
  budget: z.object({
    /** Starting budget of a new manager (client, 29 Nov: flat amount from Figma, replaces the PRD formula below). */
    initial: z.number().min(0).max(10_000_000_000),
    /** Kept for history only: the PRD §5.1 formula is no longer used. */
    coefficientInitial: z.number().min(0).max(10),
    coefficientMatchday: z.number().min(0).max(10),
    /** Share of positive earnings paid to the Budget; the rest goes to the Blocked Account. 100 since the client's rules of 16 Dec (was 70, PRD §11.6). */
    positiveShareToBudgetPct: z.number().int().min(0).max(100),
  }),
  transfers: z.object({
    fixedMercadoCommission: z.number().min(0),
    tax: z.object({ mercado: z.array(taxStep).length(3), direct: z.array(taxStep).length(3) }),
    /** Effect of one purchase / sale on a player's value: ±20k, in full, for a direct transfer and in the Mercato (client, 16 Dec). */
    impactBuy: z.number().min(0),
    impactSale: z.number().min(0),
    /** Share of a player's Mercato change that goes into the price paid by buyers and received by sellers. */
    mercadoSharePct: z.number().min(0).max(100),
  }),
  /**
   * Player-value rules applied by the database (A7). The MarketFoot-value demand effect of a free transfer is
   * transfers.impactBuy / impactSale; the Mercato applies the same impacts to the value and mercadoSharePct of them to the price.
   */
  market: z.object({
    /** Lowest MarketFoot value a player can fall to (sales, Mercato closing prices, season start values). */
    valueFloor: z.number().min(0).max(1_000_000_000),
    /** Real-value movement of one free-transfer purchase / sale. */
    directDemandReal: z.number().min(0).max(100_000_000),
  }),
  captain: z.object({ multiplier: z.number().min(1).max(10) }),
  predictions: z.object({
    /** Client, 29 Nov (Figma): one flat reward per correct prediction. */
    rewardPerCorrect: z.number().min(0).max(100_000_000),
    /** Share of prediction earnings paid to the Budget; the rest goes to the Blocked Account. */
    shareToBudgetPct: z.number().int().min(0).max(100),
    /** Kept for history only: the PRD §12.4 curve is no longer used. */
    cubic: z.number(), linear: z.number(), base: z.number(), scale: z.number(),
    min: z.number(), max: z.number(), negativePayoutDeducted: z.boolean(),
  }),
  bonus: z.object({
    gainPct: z.number().min(0).max(100),
    list: z.array(z.object({ id: z.enum(bonusIds), enabled: z.boolean(), maxPerSeason: z.number().int().min(0).max(34) })).length(bonusIds.length),
  }),
  freeze: z.object({ hoursBeforeKickoff: z.number().min(0).max(24) }),
  /**
   * Primes (client, 29 Nov: Figma "Barèmes – Primes"). One amount per position, weighted by the minutes played:
   * "haute" (PH, ×1.9 → ×1) for actions, "basse" (PB, ×0.1 → ×1) for presence-type primes. Index = 10-minute band, last = 90'+.
   */
  primes: z.object({
    weighting: z.object({ high: z.array(z.number().min(0).max(10)).length(10), low: z.array(z.number().min(0).max(10)).length(10) }),
    appearance: perPosition, goal: perPosition, penaltyScored: perPosition, assist: perPosition, cleanSheet: perPosition,
    hatTrick: perPosition, save: perPosition, eightSaves: perPosition,
    yellow: perPosition, red: perPosition, penaltyMissed: perPosition, ownGoal: perPosition, conceded: perPosition,
    /** A player who did not play. Not in Figma: kept editable, 0 by default. */
    notPlayed: money,
  }),
  teamResult: z.object({ home_win: money, away_win: money, home_draw: money, away_draw: money, home_loss: money, away_loss: money }),
  honours: z.record(z.enum(honoursCategories), z.record(z.enum(honoursBandKeys), z.number().int().min(0))),
  /** Trophy images changed from Barèmes → Palmarès, keyed "category:band" (client, 29 Nov). Missing keys use /images/trophies. */
  trophyImages: z.record(z.string().regex(/^[a-z_]+:\d+$/), z.string().url().max(500)),
  schedule: z.object({
    /** Client, 11 Dec: "auto" opens / closes the Mercato at the planned times (/api/cron/mercato-tick); "manual" leaves every step to the admin. A matchday can override it (matchdays.mercato_mode). */
    mode: z.enum(["auto", "manual"]).default("auto"),
    mercatoOpen: z.object({ day: weekday, time }),
    mercatoClose: z.object({ day: weekday, time }),
    thaw: z.object({ day: weekday, time }),
  }),
});
export type RulesSettings = z.infer<typeof rulesSettingsSchema>;

const flat = (value: number) => ({ GK: value, DF: value, MF: value, FW: value });
const honoursRow = (points: Partial<Record<(typeof honoursBandKeys)[number], number>>) =>
  Object.fromEntries(honoursBandKeys.map((band) => [band, points[band] ?? 0])) as Record<(typeof honoursBandKeys)[number], number>;

/** PRD v3.2.0 reference values (§5.1, §8.4, §9, §11, §12.4, §16.1, §23). */
export const defaultRulesSettings: RulesSettings = {
  budget: { initial: marketfootRulesConfig.initialBudget.flat, coefficientInitial: 0.8, coefficientMatchday: 0.02, positiveShareToBudgetPct: 100 },
  transfers: {
    fixedMercadoCommission: marketfootRulesConfig.transfers.fixedMercadoCommission,
    tax: {
      mercado: [{ throughMatchday: 17, rate: 0.08 }, { throughMatchday: 26, rate: 0.07 }, { throughMatchday: 34, rate: 0.06 }],
      direct: [{ throughMatchday: 17, rate: 0.1 }, { throughMatchday: 26, rate: 0.09 }, { throughMatchday: 34, rate: 0.08 }],
    },
    impactBuy: 20_000, impactSale: 20_000, mercadoSharePct: 50,
  },
  market: { ...marketfootRulesConfig.market },
  captain: { multiplier: 2 },
  predictions: { rewardPerCorrect: 150_000, shareToBudgetPct: 100, cubic: 0.008, linear: 8, base: 400, scale: 1200, min: -2_000_000, max: 2_000_000, negativePayoutDeducted: true },
  bonus: { gainPct: 10, list: bonusIds.map((id) => ({ id, enabled: true, maxPerSeason: 4 })) },
  freeze: { hoursBeforeKickoff: 2 },
  primes: {
    weighting: {
      high: [1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1, 1],
      low: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
    },
    appearance: flat(80_000),
    goal: { GK: 250_000, DF: 210_000, MF: 180_000, FW: 150_000 },
    penaltyScored: flat(100_000),
    assist: { GK: 210_000, DF: 180_000, MF: 150_000, FW: 120_000 },
    cleanSheet: { GK: 100_000, DF: 100_000, MF: 50_000, FW: 20_000 },
    hatTrick: flat(100_000),
    save: flat(15_000),
    eightSaves: flat(100_000),
    yellow: { GK: -80_000, DF: -40_000, MF: -60_000, FW: -80_000 },
    red: flat(-150_000),
    penaltyMissed: flat(-100_000),
    ownGoal: flat(-100_000),
    conceded: flat(-10_000),
    notPlayed: -200_000, // client, 6 Dec: "Non joué" stays at −200 k€
  },
  teamResult: { away_win: 130_000, home_win: 80_000, away_draw: 30_000, home_draw: -20_000, away_loss: -70_000, home_loss: -120_000 },
  honours: {
    overall: honoursRow({ 1: 300, 2: 250, 3: 200, 10: 150, 20: 100, 30: 75, 50: 50, 100: 25 }),
    first_half: honoursRow({ 1: 15, 2: 10, 3: 5 }),
    primes: honoursRow({ 1: 70, 2: 60, 3: 50, 10: 30, 20: 25, 30: 20, 50: 10, 100: 6 }),
    predictions: honoursRow({ 1: 35, 2: 30, 3: 25, 10: 15, 20: 10, 30: 8, 50: 6, 100: 4 }),
    matchday_primes: honoursRow({ 1: 15, 2: 12, 3: 10, 10: 5, 20: 4, 30: 3, 50: 2, 100: 1 }),
    matchday_predictions: honoursRow({ 1: 5 }),
  },
  trophyImages: {},
  schedule: { mode: "auto", mercatoOpen: { day: 1, time: "20:00" }, mercatoClose: { day: 2, time: "20:00" }, thaw: { day: 2, time: "20:30" } },
};

let active: RulesSettings = defaultRulesSettings;
export function getRulesSettings(): RulesSettings { return active; }
export function setRulesSettings(next: RulesSettings) { active = next; }

/** Deep-merges stored (possibly older) settings over the defaults so new keys always have a value. */
export function mergeWithDefaults(stored: unknown): RulesSettings {
  const merge = (base: unknown, patch: unknown): unknown => {
    if (Array.isArray(base)) return Array.isArray(patch) && patch.length === base.length ? patch.map((item, i) => merge(base[i], item)) : base;
    // Open records (e.g. trophyImages, empty by default) keep whatever was stored; the schema validates the entries.
    if (base && typeof base === "object" && Object.keys(base).length === 0) return patch && typeof patch === "object" && !Array.isArray(patch) ? patch : base;
    if (base && typeof base === "object") {
      const source = (patch && typeof patch === "object" ? patch : {}) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(base).map(([key, value]) => [key, merge(value, source[key])]));
    }
    return typeof patch === typeof base ? patch : base;
  };
  const parsed = rulesSettingsSchema.safeParse(merge(defaultRulesSettings, stored));
  return parsed.success ? parsed.data : defaultRulesSettings;
}
