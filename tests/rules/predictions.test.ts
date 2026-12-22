import test from "node:test";
import assert from "node:assert/strict";
import { calculateGamerResultPct, calculateMatchdayAveragePct, calculatePredictionEarnings, getMatchOutcome } from "../../src/rules";

test("match outcome follows 1/N/2", () => { assert.equal(getMatchOutcome(2, 1), "1"); assert.equal(getMatchOutcome(1, 1), "N"); assert.equal(getMatchOutcome(0, 3), "2"); });
test("forgotten prediction stays in the denominator", () => { assert.equal(calculateGamerResultPct(9, 10), 90); assert.throws(() => calculateGamerResultPct(1, 0)); });
test("average over the population", () => { assert.equal(calculateMatchdayAveragePct([50, 70, 90]), 70); });

// Client, 29 Nov (Figma): one flat reward per correct prediction (150 000 € by default), paid to the budget in full since 16 Dec.
test("each correct prediction pays the flat reward, all to the budget", () => {
  const r = calculatePredictionEarnings(60, 50, 6);
  assert.equal(r.earnings, 900_000);
  assert.equal(r.budgetDelta, 900_000);
  assert.equal(r.lockedAccountDelta, 0);
  assert.equal(r.budgetDelta + r.lockedAccountDelta, r.earnings);
});
test("no correct prediction pays nothing and is never negative", () => {
  const r = calculatePredictionEarnings(0, 100, 0);
  assert.equal(r.earnings, 0); assert.equal(r.budgetDelta, 0); assert.equal(r.lockedAccountDelta, 0);
});
test("result % and the matchday average are still reported", () => {
  const r = calculatePredictionEarnings(70, 56, 7);
  assert.equal(r.resultPct, 70); assert.equal(r.averagePct, 56); assert.equal(r.x, 14); assert.equal(r.earnings, 1_050_000);
});
test("an invalid count of correct predictions is refused", () => {
  assert.throws(() => calculatePredictionEarnings(50, 50, -1));
  assert.throws(() => calculatePredictionEarnings(50, 50, 1.5));
});
