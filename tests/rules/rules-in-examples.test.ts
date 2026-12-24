// The client's "Rules in examples" (16 Dec 2026), with the document's own figures. Volumes and budgets run against the
// database in tests/database/rules-in-examples.test.ts.
import test from "node:test";
import assert from "node:assert/strict";
import { applyCaptainMultiplier, applyMercadoValueChange, applyPrimeToValue, calculateBonusAmount, calculateMercadoDemandDelta, calculateMercadoPrice, defaultRulesSettings, distributeEarnings, validateDirectTransfer, validateMercadoOrder } from "@/rules";

const M = 1_000_000;
/** Budget and value change of a matchday, from the other starters' total, the captain, the substitutes and the predictions. */
const matchday = (others: number, captain: number, bench: number, predictions: number, bonus: boolean) => {
  const starters = others + applyCaptainMultiplier(captain);
  const budget = distributeEarnings(starters + (bonus ? calculateBonusAmount(starters) : 0) + predictions);
  assert.equal(budget.lockedAccount, 0);
  return { budget: budget.budget, value: others + captain + bench };
};

test("message: 50 purchases raise the value by 1 M€ and the buyer gains 500 k€", () => {
  const before = 10 * M, after = applyMercadoValueChange(before, calculateMercadoDemandDelta(50, 0));
  assert.equal(after - before, 1_000_000);
  assert.equal(after - calculateMercadoPrice(before, after), 500_000);
});

test("part 2: 300 k€ of primes as captain, starter or substitute", () => {
  assert.deepEqual([applyCaptainMultiplier(300_000), applyPrimeToValue(10 * M, 300_000) - 10 * M], [600_000, 300_000]);
});

test("scenarios 1 to 4: earnings go to the budget, base primes to the values", () => {
  assert.deepEqual(matchday(900_000, 300_000, 400_000, 350_000, true), { budget: 2 * M, value: 1_600_000 });
  assert.equal(matchday(900_000, 300_000, 400_000, 350_000, false).budget, 1_850_000);
  const bad = matchday(-500_000, -100_000, 200_000, 100_000, true);
  assert.deepEqual(bad, { budget: -600_000, value: -400_000 });
  assert.equal(400_000 + bad.budget, -200_000, "scenario 4: the budget may go below zero");
  assert.equal(calculateBonusAmount(1_234_000), 123_000, "123.4 k€ becomes 123 k€");
});

test("part 3: an order is checked with the whole order book", () => {
  const order = (budget: number, pendingOrdersNet = 0) => validateMercadoOrder({ budget, pendingOrdersNet, soldValue: 5 * M, boughtValue: 10 * M, matchday: 2, transfersAlreadyMade: 1 });
  const rich = order(6 * M); assert.ok(rich.ok); assert.equal(rich.value.resultingMercadoBudget, 200_000);
  assert.equal(rich.value.fixedCommission, 0); assert.equal(rich.value.tax, 800_000);
  assert.equal(order(2 * M).ok, false);
  const funded = order(2 * M, 4_600_000); assert.ok(funded.ok); assert.equal(funded.value.resultingMercadoBudget, 800_000);
});

test("scenarios 5 to 7, 9 and 10: the value takes all of the change, the price half of it", () => {
  const run = (value: number, purchases: number, sales: number) => { const after = applyMercadoValueChange(value * M, calculateMercadoDemandDelta(purchases, sales)); return [after / M, calculateMercadoPrice(value * M, after) / M]; };
  assert.deepEqual(run(10, 300, 50), [15, 12.5]);
  assert.deepEqual(run(10, 50, 300), [5, 7.5]);
  assert.deepEqual([250, 150, 0].map((counted) => run(10, 0, counted)), [[5, 7.5], [7, 8.5], [10, 10]]);
  assert.deepEqual(run(5, 20, 120), [3, 4]);
  assert.deepEqual(run(5, 120, 20), [7, 6]);
  // The floor limits the change, so the price uses what was really lost.
  assert.deepEqual(run(0.6, 0, 50), [0.5, 0.55]);
});

test("part 5: with a negative budget every transfer must make it go up", () => {
  const direct = (soldValue: number, boughtValue: number) => { const r = validateDirectTransfer({ budget: -2.5 * M, soldValue: soldValue * M, boughtValue: boughtValue * M, matchday: 2, transfersAlreadyMade: 1 }); return r.ok ? r.value.resultingBudget / M : null; };
  assert.deepEqual([direct(10, 5), direct(10, 9), direct(10, 10), direct(5, 10)], [2, -2.4, null, null]);
  const mercato = (boughtValue: number) => { const r = validateMercadoOrder({ budget: -2.5 * M, pendingOrdersNet: 0, soldValue: 10 * M, boughtValue: boughtValue * M, matchday: 2, transfersAlreadyMade: 0 }); return r.ok ? r.value.resultingMercadoBudget / M : null; };
  assert.deepEqual([mercato(5), mercato(10)], [2.1, null]);
  assert.equal(mercato(9), -2.22, "may stay negative as long as it goes up");
});

test("defaults match the document", () => {
  const { transfers, budget, predictions } = defaultRulesSettings;
  assert.deepEqual([transfers.fixedMercadoCommission, transfers.impactBuy, transfers.impactSale, transfers.mercadoSharePct, transfers.tax.mercado[0].rate, transfers.tax.direct[0].rate, budget.positiveShareToBudgetPct, predictions.shareToBudgetPct], [0, 20_000, 20_000, 50, 0.08, 0.1, 100, 100]);
});
