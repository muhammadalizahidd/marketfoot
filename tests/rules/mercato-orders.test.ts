import test from "node:test";
import assert from "node:assert/strict";

import { estimateMercatoBudget, estimateOrderCost, checkTransferBudget } from "@/rules/transfers";

// Same sum as SQL submit_mercado_order: budget + Σ(sold − bought − tax − commission) must stay ≥ 0.
const order = (soldValue: number, boughtValue: number, tax: number, commission = 100_000) => ({ soldValue, boughtValue, tax, commission });

test("estimateOrderCost: sale minus purchase, tax and commission", () => {
  assert.equal(estimateOrderCost(order(3_510_000, 11_890_000, 832_300)), -9_312_300);
  assert.equal(estimateOrderCost(order(18_600_000, 12_910_000, 903_700, 0)), 4_786_300);
});

test("estimateMercatoBudget: current budget plus every pending order", () => {
  assert.equal(estimateMercatoBudget(2_210_000, []), 2_210_000);
  assert.equal(estimateMercatoBudget(20_000_000, [order(3_510_000, 11_890_000, 832_300), order(18_600_000, 12_910_000, 903_700)]), 15_374_000);
});

test("Dans mon budget, direct: the purchase plus its tax must fit in budget + sale", () => {
  // 10 M€ budget, 10 % tax: a 9.1 M€ player costs 10.01 M€ and is refused, a 9.09 M€ one costs 9.999 M€ and passes.
  assert.equal(checkTransferBudget({ mode: "direct", budget: 10_000_000, soldValue: 0, boughtValue: 9_100_000, taxRate: 0.1 }).ok, false);
  assert.equal(checkTransferBudget({ mode: "direct", budget: 10_000_000, soldValue: 0, boughtValue: 9_090_000, taxRate: 0.1 }).ok, true);
});

test("Dans mon budget, mercato: also pays the commission and the pending orders", () => {
  const input = { mode: "mercado" as const, budget: 10_000_000, soldValue: 0, boughtValue: 9_000_000, taxRate: 0.08 };
  assert.equal(checkTransferBudget({ ...input, commission: 100_000 }).ok, true); // 9.82 M€ of 10 M€
  assert.equal(checkTransferBudget({ ...input, commission: 100_000, pendingOrdersNet: -300_000 }).ok, false); // 9.82 > 9.7
});
