import { getRulesSettings } from "./settings";

/**
 * Starting budget of a new manager. Client, 29 Nov (Figma "Barèmes – Général"): a flat amount set in the Barèmes (100 M€ by
 * default), replacing the PRD §5 formula AVG × 19 × COEFF_INI + NB_MATCHDAY × COEFF_STEP. The arguments are still validated
 * so existing callers keep their contract.
 */
export function calculateInitialBudget(averagePlayerValue: number, matchdaysPlayed: number): number {
  if (!Number.isFinite(averagePlayerValue) || averagePlayerValue < 0) throw new Error("La valeur moyenne doit être positive.");
  if (!Number.isInteger(matchdaysPlayed) || matchdaysPlayed < 0) throw new Error("Le nombre de journées doit être un entier positif.");
  return getRulesSettings().budget.initial;
}
