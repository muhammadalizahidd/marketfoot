import test from "node:test";
import assert from "node:assert/strict";

import { estimateMercatoBudget, estimateOrderCost } from "@/rules/transfers";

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
