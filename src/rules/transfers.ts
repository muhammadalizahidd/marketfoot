import { marketfootRulesConfig } from "./config";
import { getRulesSettings } from "./settings";
import type { RuleResult } from "./types";
import { moneyRatio, moneySum } from "./money";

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
  const tax = moneyRatio(input.boughtValue,taxPercent(getTransferTaxRate(input.matchday,"direct")),100);
  const resultingBudget = moneySum(input.budget,input.soldValue,-input.boughtValue,-tax);
  if (resultingBudget < 0 && (input.budget >= 0 || resultingBudget <= input.budget)) return { ok: false, code: "INSUFFICIENT_BUDGET", message: "Le transfert doit couvrir ses frais ou réduire votre budget négatif." };
  return { ok: true, value: { tax, resultingBudget } };
}

/** Source §12.1 / §12.2. Commission remains configurable because worked examples conflict. */
export function calculateMercadoOrderCost(input: { soldValue: number; boughtValue: number; matchday: number }): { tax: number; fixedCommission: number; netBudgetChange: number } {
  const tax = moneyRatio(input.boughtValue,taxPercent(getTransferTaxRate(input.matchday,"mercado")),100);
  const fixedCommission = getRulesSettings().transfers.fixedMercadoCommission;
  return { tax, fixedCommission, netBudgetChange: moneySum(input.soldValue,-input.boughtValue,-tax,-fixedCommission) };
}

export function validateMercadoOrder(input: { availableMercadoBudget: number; soldValue: number; boughtValue: number; matchday: number; transfersAlreadyMade: number }): RuleResult<{ tax: number; fixedCommission: number; resultingMercadoBudget: number }> {
  if (input.transfersAlreadyMade >= marketfootRulesConfig.transfers.quotaPerMatchday) return { ok: false, code: "TRANSFER_QUOTA", message: "Le quota de 4 transferts entre deux journées est atteint." };
  const cost = calculateMercadoOrderCost(input);
  const resultingMercadoBudget = moneySum(input.availableMercadoBudget,cost.netBudgetChange);
  if (resultingMercadoBudget < 0) return { ok: false, code: "MERCADO_BUDGET", message: "Ton budget Mercato ne couvre pas cet ordre." };
  return { ok: true, value: { tax: cost.tax, fixedCommission: cost.fixedCommission, resultingMercadoBudget } };
}

/** Source §13: the window-wide value movement is half the €20k buy/sell demand effect. */
export function calculateMercadoDemandDelta(purchases: number, sales: number): number {
  if (!Number.isInteger(purchases) || !Number.isInteger(sales) || purchases < 0 || sales < 0) throw new Error("Les volumes Mercato doivent être des entiers positifs.");
  const { impactBuy, impactSale, mercadoSharePct } = getRulesSettings().transfers;
  return ((purchases * impactBuy - sales * impactSale) * mercadoSharePct) / 100;
}

/** Barèmes market.valueFloor (500 000 € by default): no MarketFoot value falls below it (SQL: rule_num('market.valueFloor')). */
export function getValueFloor(): number {
  return getRulesSettings().market.valueFloor;
}

/** Mercato closing price: the value moved by the demand delta, never below the floor. Mirrors commit_mercado_run. */
export function applyMercadoClosingPrice(beforeValue: number, delta: number): number {
  return Math.max(getValueFloor(), beforeValue + delta);
}

/**
 * Whether a gamer can pay for one transfer, exactly as the database decides it (complete_direct_transfer /
 * submit_mercado_order). Direct: budget + sale - purchase - tax must stay >= 0, or improve a negative budget.
 * Mercato: the budget after every pending order, minus this order's purchase, tax and fixed commission, must stay >= 0.
 * The panel's "Dans mon budget" filter and its submit button both use it, so a listed player can really be bought.
 */
export function checkTransferBudget(input: { mode: TransferMode; budget: number; pendingOrdersNet?: number; soldValue: number; boughtValue: number; taxRate: number; commission?: number }): { tax: number; resultingBudget: number; ok: boolean } {
  const tax = moneyRatio(input.boughtValue, taxPercent(input.taxRate), 100);
  if (input.mode === "mercado") {
    const resultingBudget = moneySum(input.budget, input.pendingOrdersNet ?? 0, input.soldValue, -input.boughtValue, -tax, -(input.commission ?? 0));
    return { tax, resultingBudget, ok: resultingBudget >= 0 };
  }
  const resultingBudget = moneySum(input.budget, input.soldValue, -input.boughtValue, -tax);
  return { tax, resultingBudget, ok: resultingBudget >= 0 || (input.budget < 0 && resultingBudget > input.budget) };
}

/** What a placed order does to the budget at submission values: the same sum `submit_mercado_order` checks. */
export function estimateOrderCost(order: { soldValue: number; boughtValue: number; tax: number; commission: number }): number {
  return moneySum(order.soldValue, -order.boughtValue, -order.tax, -order.commission);
}

/** The Mercato budget after every pending order (PRD §9.1): what the database requires to stay at or above zero. */
export function estimateMercatoBudget(budget: number, pendingOrders: readonly { soldValue: number; boughtValue: number; tax: number; commission: number }[]): number {
  return moneySum(budget, ...pendingOrders.map(estimateOrderCost));
}
