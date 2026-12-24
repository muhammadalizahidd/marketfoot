import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { applyMercadoValueChange, calculateInitialBudget, calculateMercadoOrderCost, getValueFloor, validateDirectTransfer } from "../../src/rules";
import { taxPercent } from "../../src/rules/transfers";
import { defaultRulesSettings, mergeWithDefaults, rulesSettingsSchema, setRulesSettings } from "../../src/rules/settings";

const migration = readFileSync("supabase/migrations/202612240047_mercato_full_value_half_price.sql", "utf8");
const sqlDefaults = new Map([...migration.matchAll(/when '([a-zA-Z0-9_.]+)' then ([0-9.]+)/g)].map((m) => [m[1], Number(m[2])]));
const read = (path: string) => path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], defaultRulesSettings);

test("every SQL rule_default equals the TypeScript Barèmes default", () => {
  assert.ok(sqlDefaults.size >= 19, "the defaults table was parsed");
  for (const [path, value] of sqlDefaults) assert.equal(read(path), value, path);
});

test("new keys keep today's values", () => {
  assert.equal(defaultRulesSettings.market.valueFloor, 500_000);
  assert.equal(defaultRulesSettings.market.directDemandReal, 10_000);
  assert.equal(defaultRulesSettings.budget.initial, 100_000_000);
  assert.equal(defaultRulesSettings.transfers.impactBuy, 20_000);
  assert.equal(defaultRulesSettings.transfers.impactSale, 20_000);
});

test("older stored settings without the market keys get the defaults", () => {
  const merged = mergeWithDefaults({ budget: { initial: 80_000_000 } });
  assert.deepEqual(merged.market, { valueFloor: 500_000, directDemandReal: 10_000 });
  assert.equal(merged.budget.initial, 80_000_000);
  assert.equal(rulesSettingsSchema.safeParse({ ...defaultRulesSettings, market: { valueFloor: -1, directDemandReal: 0 } }).success, false);
});

test("the floor, the starting budget and the commission follow the active settings", () => {
  try {
    assert.equal(applyMercadoValueChange(510_000, -30_000), 500_000);
    setRulesSettings({ ...defaultRulesSettings, market: { valueFloor: 300_000, directDemandReal: 10_000 }, budget: { ...defaultRulesSettings.budget, initial: 90_000_000 }, transfers: { ...defaultRulesSettings.transfers, fixedMercadoCommission: 50_000 } });
    assert.equal(getValueFloor(), 300_000);
    assert.equal(applyMercadoValueChange(510_000, -30_000), 480_000);
    assert.equal(applyMercadoValueChange(310_000, -30_000), 300_000);
    assert.equal(calculateInitialBudget(1_000_000, 3), 90_000_000);
    assert.equal(calculateMercadoOrderCost({ soldValue: 1_000_000, boughtValue: 1_000_000, matchday: 1 }).fixedCommission, 50_000);
  } finally {
    setRulesSettings(defaultRulesSettings);
  }
});

test("TypeScript tax matches the SQL transfer_tax bands (10/9/8 % free, 8/7/6 % Mercato)", () => {
  const direct = (matchday: number) => { const r = validateDirectTransfer({ budget: 10_000_000, soldValue: 1_000_000, boughtValue: 1_000_000, matchday, transfersAlreadyMade: 0 }); assert.ok(r.ok); return r.value.tax; };
  const mercado = (matchday: number) => calculateMercadoOrderCost({ soldValue: 1_000_000, boughtValue: 1_000_000, matchday }).tax;
  assert.deepEqual([1, 17, 18, 26, 27, 34, 38].map(direct), [100_000, 100_000, 90_000, 90_000, 80_000, 80_000, 80_000]);
  assert.deepEqual([1, 17, 18, 26, 27, 34, 38].map(mercado), [80_000, 80_000, 70_000, 70_000, 60_000, 60_000, 60_000]);
});

test("half-percent rates round like SQL round(numeric), not like the binary rate * 100", () => {
  assert.equal(0.145 * 100 < 14.5, true, "the binary product lands just below .5");
  assert.deepEqual([0.145, 0.285, 0.565, 0.575, 0.08, 0.1].map(taxPercent), [15, 29, 57, 58, 8, 10]);
  try {
    setRulesSettings({ ...defaultRulesSettings, transfers: { ...defaultRulesSettings.transfers, tax: { ...defaultRulesSettings.transfers.tax, direct: [{ throughMatchday: 17, rate: 0.145 }, { throughMatchday: 26, rate: 0.09 }, { throughMatchday: 34, rate: 0.08 }] } } });
    const r = validateDirectTransfer({ budget: 10_000_000, soldValue: 1_000_000, boughtValue: 1_000_000, matchday: 1, transfersAlreadyMade: 0 });
    assert.ok(r.ok);
    assert.equal(r.value.tax, 150_000, "same as public.transfer_tax(1000000,false,1) = 1000000 * round(14.5) / 100");
  } finally {
    setRulesSettings(defaultRulesSettings);
  }
});
