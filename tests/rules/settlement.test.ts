import assert from "node:assert/strict";
import test from "node:test";

import { applyPrimeToValue, calculateMercadoDemandDelta, calculateSettlementEffect, defaultRulesSettings, distributeEarnings, foldBonusIntoEffects, setRulesSettings } from "../../src/rules";

const starter = { snapshotId: "snapshot", gamerId: "gamer", playerId: "player", clubId: "club", position: "GK" as const, isStarter: true, isCaptain: false };
const cleanWin = { started: true, minutesPlayed: 90, goals: 1, assists: 0, ownGoals: 0, yellowCards: 0, redCards: 0, penaltiesScored: 0, penaltiesMissed: 0, penaltiesSaved: 0, saves: 0, substitutionsOut: 0 };

test("settlement applies starter barème, team result, captain and pays everything to the budget", () => {
  const result = calculateSettlementEffect({ ...starter, isCaptain: true }, cleanWin, { isPostponed: false, goalsConceded: 0, teamResult: "home_win" });
  assert.ok(result);
  // Figma scale (client, 29 Nov): GK, 90', goal 250k + appearance 80k + clean sheet 100k + home win 80k.
  assert.equal(result.normalEffect, 510_000);
  assert.equal(result.captainAdjustment, 510_000);
  assert.equal(result.gamerEffect, 1_020_000);
  assert.deepEqual({ budget: result.budgetDelta, locked: result.lockedAccountDelta }, { budget: 1_020_000, locked: 0 });
});

test("negative earnings debit only the transfer budget", () => {
  assert.deepEqual(distributeEarnings(-200_000), { budget: -200_000, lockedAccount: 0 });
});

test("postponed fixtures defer original matchday settlement", () => {
  assert.equal(calculateSettlementEffect(starter, cleanWin, { isPostponed: true }), null);
});

test("bench players use the same scale (their primes are Bench primes downstream)", () => {
  const result = calculateSettlementEffect({ ...starter, isStarter: false }, cleanWin, { isPostponed: false, goalsConceded: 0, teamResult: "home_win" });
  assert.ok(result);
  assert.equal(result.normalEffect, 510_000);
  assert.equal(result.calculation.isStarter, false);
});

test("A1: a scoring bench player keeps his prime but credits neither the Budget nor the blocked account", () => {
  const result = calculateSettlementEffect({ ...starter, position: "FW", isStarter: false }, { ...cleanWin, minutesPlayed: 62 }, { isPostponed: false, goalsConceded: 0, teamResult: "home_win" });
  assert.ok(result);
  assert.equal(result.gamerEffect, 321_000, "bench prime stays in gamerEffect (Bench ranking, squad value)");
  assert.equal(result.budgetDelta, 0);
  assert.equal(result.lockedAccountDelta, 0);
  assert.equal(result.calculation.bench, true);
});

test("A1: a negative bench prime does not debit the Budget either", () => {
  const sentOff = { ...cleanWin, goals: 0, redCards: 1, ownGoals: 1 };
  const result = calculateSettlementEffect({ ...starter, position: "DF", isStarter: false }, sentOff, { isPostponed: false, goalsConceded: 3, teamResult: "away_loss" });
  assert.ok(result);
  assert.ok(result.gamerEffect < 0);
  assert.deepEqual({ budget: result.budgetDelta, locked: result.lockedAccountDelta }, { budget: 0, locked: 0 });
});

test("A1: starters are paid and flagged as non-bench", () => {
  const result = calculateSettlementEffect({ ...starter, position: "FW" }, { ...cleanWin, minutesPlayed: 62 }, { isPostponed: false, goalsConceded: 0, teamResult: "home_win" });
  assert.ok(result);
  assert.equal(result.calculation.bench, false);
  assert.deepEqual({ budget: result.budgetDelta, lockedAccount: result.lockedAccountDelta }, distributeEarnings(321_000));
});

test("settlement applies the playing-time weighting (client example: 321 000 €)", () => {
  const dembele = { ...starter, position: "FW" as const };
  const result = calculateSettlementEffect(dembele, { ...cleanWin, minutesPlayed: 62 }, { isPostponed: false, goalsConceded: 0, teamResult: "home_win" });
  assert.ok(result);
  assert.equal(result.normalEffect, 321_000);
  assert.equal(result.calculation.teamEffect, 56_000);
  assert.equal(result.budgetDelta + result.lockedAccountDelta, result.gamerEffect);
});

test("the blocked share still works when the admin sets one", () => {
  setRulesSettings({ ...defaultRulesSettings, budget: { ...defaultRulesSettings.budget, positiveShareToBudgetPct: 70 } });
  try { assert.deepEqual(distributeEarnings(1_020_000), { budget: 714_000, lockedAccount: 306_000 }); }
  finally { setRulesSettings(defaultRulesSettings); }
});

test("client document, 16 Dec: Loiduplus J1 earns 2 504 k€ and totals 105 106 k€", () => {
  const starters = 2_004_000, predictions = 300_000;
  const rows = [{ gamerId: "g", gamerEffect: starters, budgetDelta: starters, lockedAccountDelta: 0, calculation: { isStarter: true } }];
  const bonus = foldBonusIntoEffects(rows, "g", "la-chatte-a-dede", true);
  assert.equal(bonus, 200_000, "200 400 € rounds to 200 k€");
  const earnings = rows[0].budgetDelta + predictions;
  assert.equal(earnings, 2_504_000);
  const budget = 1_020_483 + earnings, squad = 98_979_917 + 2_602_000;
  assert.equal(budget + squad, 105_106_400);
});

test("a negative captain is doubled too", () => {
  const result = calculateSettlementEffect({ ...starter, position: "DF", isCaptain: true }, { ...cleanWin, goals: 0, redCards: 1, ownGoals: 1 }, { isPostponed: false, goalsConceded: 3, teamResult: "away_loss" });
  assert.ok(result && result.normalEffect < 0);
  assert.equal(result.gamerEffect, result.normalEffect * 2);
  assert.deepEqual([result.budgetDelta, result.lockedAccountDelta], [result.gamerEffect, 0]);
});

test("a base prime moves the player's value, down to the floor only", () => {
  assert.equal(applyPrimeToValue(12_000_000, 430_000), 12_430_000);
  assert.equal(applyPrimeToValue(12_000_000, -200_000), 11_800_000);
  assert.equal(applyPrimeToValue(600_000, -200_000, 500_000), 500_000);
  assert.equal(applyPrimeToValue(400_000, -200_000, 500_000), 400_000, "a value already below the floor is not lifted");
  assert.equal(applyPrimeToValue(400_000, 50_000, 500_000), 450_000);
});

test("Mercado demand moves the value by the full €20k per net order (client, 16 Dec)", () => {
  assert.equal(calculateMercadoDemandDelta(5, 2), 60_000);
  assert.equal(calculateMercadoDemandDelta(1, 4), -60_000);
});
