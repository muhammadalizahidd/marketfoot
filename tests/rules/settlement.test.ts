import assert from "node:assert/strict";
import test from "node:test";

import { calculateMercadoDemandDelta, calculateSettlementEffect, distributeEarnings } from "../../src/rules";

const starter = { snapshotId: "snapshot", gamerId: "gamer", playerId: "player", clubId: "club", position: "GK" as const, isStarter: true, isCaptain: false };
const cleanWin = { started: true, minutesPlayed: 90, goals: 1, assists: 0, ownGoals: 0, yellowCards: 0, redCards: 0, penaltiesScored: 0, penaltiesMissed: 0, penaltiesSaved: 0, saves: 0, substitutionsOut: 0 };

test("settlement applies starter barème, team result, captain and 70/30 distribution", () => {
  const result = calculateSettlementEffect({ ...starter, isCaptain: true }, cleanWin, { isPostponed: false, goalsConceded: 0, teamResult: "home_win" });
  assert.ok(result);
  // Figma scale (client, 29 Nov): GK, 90', goal 250k + appearance 80k + clean sheet 100k + home win 80k.
  assert.equal(result.normalEffect, 510_000);
  assert.equal(result.captainAdjustment, 510_000);
  assert.equal(result.gamerEffect, 1_020_000);
  assert.deepEqual({ budget: result.budgetDelta, locked: result.lockedAccountDelta }, { budget: 714_000, locked: 306_000 });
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

test("settlement applies the playing-time weighting (client example: 321 000 €)", () => {
  const dembele = { ...starter, position: "FW" as const };
  const result = calculateSettlementEffect(dembele, { ...cleanWin, minutesPlayed: 62 }, { isPostponed: false, goalsConceded: 0, teamResult: "home_win" });
  assert.ok(result);
  assert.equal(result.normalEffect, 321_000);
  assert.equal(result.calculation.teamEffect, 56_000);
  assert.equal(result.budgetDelta + result.lockedAccountDelta, result.gamerEffect);
});

test("Mercado demand applies the configured €10k net-order movement", () => {
  assert.equal(calculateMercadoDemandDelta(5, 2), 30_000);
  assert.equal(calculateMercadoDemandDelta(1, 4), -30_000);
});
