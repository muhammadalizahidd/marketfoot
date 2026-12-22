import test from "node:test";
import assert from "node:assert/strict";
import { calculateBonusAmount, isBonusSuccessful, type BonusPlayer } from "../../src/rules";

const base: BonusPlayer = { position: "MF", isStarter: true, played: true, startedMatch: true, goals: 0, assists: 0, penaltiesScored: 0, saves: 0, teamGoalsFor: 0, teamGoalsAgainst: 0, postponed: false };
const p = (patch: Partial<BonusPlayer>): BonusPlayer => ({ ...base, ...patch });
// Client list of 6 Dec 2026.

test("football champagne: at least 4 goals by all the starters together", () => {
  assert.equal(isBonusSuccessful("football-champagne", [p({ goals: 2 }), p({ goals: 1 }), p({ goals: 1 })]), true);
  assert.equal(isBonusSuccessful("football-champagne", [p({ goals: 2 }), p({ goals: 1 })]), false);
  assert.equal(isBonusSuccessful("football-champagne", [p({ goals: 3 }), p({ goals: 1, isStarter: false })]), false, "bench goals do not count");
});
test("caviar en stock: at least 3 assists by all the starters together", () => {
  assert.equal(isBonusSuccessful("caviar-en-stock", [p({ assists: 1 }), p({ assists: 1 }), p({ assists: 1 })]), true);
  assert.equal(isBonusSuccessful("caviar-en-stock", [p({ assists: 2 })]), false);
});
test("la chatte à Dédé: a starter scores a penalty", () => {
  assert.equal(isBonusSuccessful("la-chatte-a-dede", [p({ penaltiesScored: 1, goals: 1 })]), true);
  assert.equal(isBonusSuccessful("la-chatte-a-dede", [p({ penaltiesScored: 1, goals: 1, isStarter: false })]), false);
});
test("here we go: a starter bought at the last Mercato scores", () => {
  assert.equal(isBonusSuccessful("here-we-go", [p({ boughtAtLastMercato: true, goals: 1 })]), true);
  assert.equal(isBonusSuccessful("here-we-go", [p({ boughtAtLastMercato: false, goals: 1 })]), false);
  assert.equal(isBonusSuccessful("here-we-go", [p({ boughtAtLastMercato: true, goals: 0 })]), false);
});
test("sorti du frigo: a starter who began on the real bench scores", () => {
  assert.equal(isBonusSuccessful("sorti-du-frigo", [p({ startedMatch: false, goals: 1 })]), true);
  assert.equal(isBonusSuccessful("sorti-du-frigo", [p({ startedMatch: true, goals: 1 })]), false);
});
test("prime time: a starter scores in the Sunday-evening match (Paris time)", () => {
  assert.equal(isBonusSuccessful("prime-time", [p({ goals: 1, kickoffAt: "2026-11-22T19:45:00Z" })]), true, "Sunday 22 Nov, 20:45 Paris");
  assert.equal(isBonusSuccessful("prime-time", [p({ goals: 1, kickoffAt: "2026-11-22T16:15:00Z" })]), false, "Sunday 17:15 is not the evening match");
  assert.equal(isBonusSuccessful("prime-time", [p({ goals: 1, kickoffAt: "2026-11-21T19:45:00Z" })]), false, "Saturday");
  assert.equal(isBonusSuccessful("prime-time", [p({ goals: 1, kickoffAt: "2026-09-13T18:45:00Z" })]), true, "summer time: 20:45 Paris = 18:45 UTC");
});
test("draps propres: the starting goalkeeper keeps a clean sheet with at least 4 saves", () => {
  assert.equal(isBonusSuccessful("draps-propres", [p({ position: "GK", saves: 4 })]), true, "a 0-0 counts: no win needed");
  assert.equal(isBonusSuccessful("draps-propres", [p({ position: "GK", saves: 3 })]), false);
  assert.equal(isBonusSuccessful("draps-propres", [p({ position: "GK", saves: 6, teamGoalsAgainst: 1 })]), false);
  assert.equal(isBonusSuccessful("draps-propres", [p({ position: "DF", saves: 6 })]), false);
});
test("cholismo: at least two starters win 1-0", () => {
  assert.equal(isBonusSuccessful("cholismo", [p({ teamGoalsFor: 1 }), p({ teamGoalsFor: 1 })]), true);
  assert.equal(isBonusSuccessful("cholismo", [p({ teamGoalsFor: 1 }), p({ teamGoalsFor: 2 })]), false);
  assert.equal(isBonusSuccessful("cholismo", [p({ teamGoalsFor: 1 }), p({ teamGoalsFor: 1, isStarter: false })]), false);
});
test("postponed matches never count, and retired bonuses no longer pay", () => {
  assert.equal(isBonusSuccessful("la-chatte-a-dede", [p({ penaltiesScored: 1, goals: 1, postponed: true })]), false);
  for (const retired of ["turpin", "clean-sheets", "fergie-time"]) assert.equal(isBonusSuccessful(retired, [p({ penaltiesScored: 1, goals: 3, position: "GK", saves: 9 })]), false);
});
test("bonus pays 10% of positive starters' primes only", () => {
  assert.equal(calculateBonusAmount(1_000_000), 100_000);
  assert.equal(calculateBonusAmount(2_004_000), 200_000, "rounded to the nearest 1 000 €");
  assert.equal(calculateBonusAmount(2_005_000), 201_000);
  assert.equal(calculateBonusAmount(-500_000), 0);
  assert.equal(calculateBonusAmount(0), 0);
});

import { foldBonusIntoEffects, type BonusEffectRow } from "../../src/rules";

const row = (patch: Partial<BonusEffectRow>): BonusEffectRow => ({ gamerId: "g1", gamerEffect: 0, budgetDelta: 0, lockedAccountDelta: 0, calculation: { isStarter: true }, ...patch });
test("a successful bonus is folded into the largest starter row and keeps every row balanced", () => {
  const rows = [row({ gamerEffect: 1_000_000, budgetDelta: 700_000, lockedAccountDelta: 300_000 }), row({ gamerEffect: 500_000, budgetDelta: 350_000, lockedAccountDelta: 150_000 }), row({ gamerEffect: 9_000_000, budgetDelta: 6_300_000, lockedAccountDelta: 2_700_000, calculation: { isStarter: false } })];
  const amount = foldBonusIntoEffects(rows, "g1", "la-chatte-a-dede", true);
  assert.equal(amount, 150_000, "10% of the starters' 1.5M (the bench row is ignored)");
  assert.equal(rows[0].gamerEffect, 1_150_000); assert.equal(rows[0].budgetDelta, 850_000); assert.equal(rows[0].lockedAccountDelta, 300_000);
  for (const r of rows) assert.equal(r.budgetDelta + r.lockedAccountDelta, r.gamerEffect, "each row stays balanced");
  assert.equal(rows[0].bonusAdjustment, 150_000); assert.equal(rows[0].calculation.bonus, "la-chatte-a-dede");
  assert.equal(rows[2].gamerEffect, 9_000_000, "the bench row is untouched");
});
test("no bonus when it fails, when starters earned nothing, or for another gamer", () => {
  const rows = [row({ gamerEffect: 1_000_000, budgetDelta: 700_000, lockedAccountDelta: 300_000 })];
  assert.equal(foldBonusIntoEffects(rows, "g1", "la-chatte-a-dede", false), 0);
  assert.equal(foldBonusIntoEffects(rows, "other", "la-chatte-a-dede", true), 0);
  const negative = [row({ gamerEffect: -400_000, budgetDelta: -400_000 })];
  assert.equal(foldBonusIntoEffects(negative, "g1", "la-chatte-a-dede", true), 0, "never a negative bonus");
  assert.equal(rows[0].gamerEffect, 1_000_000);
});
