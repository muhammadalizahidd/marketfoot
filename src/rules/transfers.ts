import { marketfootRulesConfig } from "./config";
import { getRulesSettings } from "./settings";
import type { RuleResult } from "./types";
import { moneyPercent, moneySum } from "./money";

export type TransferMode = "direct" | "mercado";

/** Source §9.1. Rates stay configurable because §10 records conflicting source schedules. */
export function getTransferTaxRate(matchday: number, mode: TransferMode): number {
  if (!Number.isInteger(matchday) || matchday < 1) throw new Error("La journée doit être un entier positif.");
  const schedule = getRulesSettings().transfers.tax[mode];
  return schedule.find((entry) => matchday <= entry.throughMatchday)?.rate ?? schedule.at(-1)!.rate;
}

/**
 * Whole-percent tax rate, rounded half up from the decimal rate (0.145 -> 15). `rate * 100` alone can land just below .5
 * in binary (0.145 * 100 = 14.499999999999998); the 9-digit rounding first removes that error so the result matches
 * SQL public.transfer_tax (round(numeric)), which recomputes the tax and refuses any difference.
 */
export function taxPercent(rate: number): number {
  return Math.round(Number((rate * 100).toFixed(9)));
}

/** Source §9.2: budget + value sold must cover the purchase value plus tax. */
export function validateDirectTransfer(input: { budget: number; soldValue: number; boughtValue: number; matchday: number; transfersAlreadyMade: number }): RuleResult<{ tax: number; resultingBudget: number }> {
  if (input.transfersAlreadyMade >= marketfootRulesConfig.transfers.quotaPerMatchday) return { ok: false, code: "TRANSFER_QUOTA", message: "Le quota de 4 transferts entre deux journées est atteint." };
  const tax = moneyPercent(input.boughtValue, taxPercent(getTransferTaxRate(input.matchday, "direct")));
  const resultingBudget = moneySum(input.budget,input.soldValue,-input.boughtValue,-tax);
  if (!isBudgetAccepted(input.budget, resultingBudget)) return { ok: false, code: "INSUFFICIENT_BUDGET", message: "Le transfert doit couvrir ses frais ou réduire votre budget négatif." };
  return { ok: true, value: { tax, resultingBudget } };
}

/** Source §12.1 / §12.2. The client's examples of 16 Dec have no commission: 0 by default, still editable in Barèmes. */
export function calculateMercadoOrderCost(input: { soldValue: number; boughtValue: number; matchday: number }): { tax: number; fixedCommission: number; netBudgetChange: number } {
  const tax = moneyPercent(input.boughtValue, taxPercent(getTransferTaxRate(input.matchday, "mercado")));
  const fixedCommission = getRulesSettings().transfers.fixedMercadoCommission;
  return { tax, fixedCommission, netBudgetChange: moneySum(input.soldValue,-input.boughtValue,-tax,-fixedCommission) };
}

/** A transfer is accepted when the budget it leaves is at least 0, or when it makes a negative budget go up (client, 16 Dec, parts 3 and 5). */
export function isBudgetAccepted(budget: number, resultingBudget: number): boolean {
  return resultingBudget >= 0 || (budget < 0 && resultingBudget > budget);
}

/** The whole order book is checked, not the order alone: `pendingOrdersNet` is what the other pending orders bring in or cost. */
export function validateMercadoOrder(input: { budget: number; pendingOrdersNet: number; soldValue: number; boughtValue: number; matchday: number; transfersAlreadyMade: number }): RuleResult<{ tax: number; fixedCommission: number; resultingMercadoBudget: number }> {
  if (input.transfersAlreadyMade >= marketfootRulesConfig.transfers.quotaPerMatchday) return { ok: false, code: "TRANSFER_QUOTA", message: "Le quota de 4 transferts entre deux journées est atteint." };
  const cost = calculateMercadoOrderCost(input);
  const resultingMercadoBudget = moneySum(input.budget, input.pendingOrdersNet, cost.netBudgetChange);
  if (!isBudgetAccepted(input.budget, resultingMercadoBudget)) return { ok: false, code: "MERCADO_BUDGET", message: input.budget < 0 ? "Ton budget est négatif : l’ensemble de tes ordres doit le faire remonter." : "Ton budget Mercato ne couvre pas cet ordre." };
  return { ok: true, value: { tax: cost.tax, fixedCommission: cost.fixedCommission, resultingMercadoBudget } };
}

/** Change of a player's value at the end of the Mercato, in full (client, 16 Dec, part 4). Sales from an initial squad are not counted by the caller. */
export function calculateMercadoDemandDelta(purchases: number, sales: number): number {
  if (!Number.isInteger(purchases) || !Number.isInteger(sales) || purchases < 0 || sales < 0) throw new Error("Les volumes Mercato doivent être des entiers positifs.");
  const { impactBuy, impactSale } = getRulesSettings().transfers;
  return purchases * impactBuy - sales * impactSale;
}

/** Barèmes market.valueFloor (500 000 € by default): no MarketFoot value falls below it (SQL: rule_num('market.valueFloor')). */
export function getValueFloor(): number {
  return getRulesSettings().market.valueFloor;
}

/** A player's value after the Mercato: the full change, never below the floor (a value already below it is not lifted). Mirrors commit_mercado_run. */
export function applyMercadoValueChange(beforeValue: number, delta: number): number {
  return Math.max(Math.min(getValueFloor(), beforeValue), moneySum(beforeValue, delta));
}

/**
 * What a buyer pays and a seller receives in the Mercato: the previous value plus transfers.mercadoSharePct (50 %) of the
 * change the player really had, to the nearest euro. An owner who keeps him gets the whole change. Mirrors commit_mercado_run.
 */
export function calculateMercadoPrice(beforeValue: number, afterValue: number): number {
  const share = (moneySum(afterValue, -beforeValue) * getRulesSettings().transfers.mercadoSharePct) / 100;
  return moneySum(beforeValue, Math.sign(share) * Math.round(Math.abs(share)));
}

/**
 * Whether a gamer can pay for one transfer, exactly as the database decides it (complete_direct_transfer /
 * submit_mercado_order): the budget left must be >= 0, or a negative budget must go up. Direct: budget + sale - purchase - tax.
 * Mercato: the same, counting every pending order of the book and the commission (0 by default).
 * The panel's "Dans mon budget" filter and its submit button both use it, so a listed player can really be bought.
 */
export function checkTransferBudget(input: { mode: TransferMode; budget: number; pendingOrdersNet?: number; soldValue: number; boughtValue: number; taxRate: number; commission?: number }): { tax: number; resultingBudget: number; ok: boolean } {
  const tax = moneyPercent(input.boughtValue, taxPercent(input.taxRate));
  if (input.mode === "mercado") {
    const resultingBudget = moneySum(input.budget, input.pendingOrdersNet ?? 0, input.soldValue, -input.boughtValue, -tax, -(input.commission ?? 0));
    return { tax, resultingBudget, ok: isBudgetAccepted(input.budget, resultingBudget) };
  }
  const resultingBudget = moneySum(input.budget, input.soldValue, -input.boughtValue, -tax);
  return { tax, resultingBudget, ok: isBudgetAccepted(input.budget, resultingBudget) };
}

/** The tax of an executed order: the whole-percent rate it was placed at, on the final price, to the nearest cent. Mirrors commit_mercado_run. */
export function calculateMercadoExecutionTax(order: { submittedTax: number; submittedBoughtValue: number }, boughtPrice: number): number {
  return moneyPercent(boughtPrice, taxPercent(order.submittedTax / order.submittedBoughtValue));
}

/** What a placed order does to the budget at submission values: the same sum `submit_mercado_order` checks. */
export function estimateOrderCost(order: { soldValue: number; boughtValue: number; tax: number; commission: number }): number {
  return moneySum(order.soldValue, -order.boughtValue, -order.tax, -order.commission);
}

/** The Mercato budget after every pending order (PRD §9.1), as the database checks it. */
export function estimateMercatoBudget(budget: number, pendingOrders: readonly { soldValue: number; boughtValue: number; tax: number; commission: number }[]): number {
  return moneySum(budget, ...pendingOrders.map(estimateOrderCost));
}
