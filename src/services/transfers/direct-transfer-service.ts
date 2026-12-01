import "server-only";
import { ensureRulesSettings } from "@/services/rules-settings";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateDirectTransfer } from "@/rules";

type DirectTransferInput = { gamerId: string; matchdayId: string; matchdayNumber: number; soldPlayerId: string; boughtPlayerId: string; soldValue: number; boughtValue: number; budget: number; transfersAlreadyMade: number };

/**
 * The database recomputes the tax from the live Barèmes and raises STALE_TRANSFER on any difference. This process caches
 * the Barèmes for a few seconds, so a STALE_TRANSFER right after a Barèmes change is retried once with fresh settings.
 */
export async function completeDirectTransfer(input: DirectTransferInput) {
  let result = await attempt(input, false);
  if (!result.ok && result.code === "STALE_TRANSFER") result = await attempt(input, true);
  if (!result.ok && result.code === "STALE_TRANSFER") throw new Error("Impossible de finaliser le transfert.");
  return result;
}

async function attempt(input: DirectTransferInput, fresh: boolean) {
  await ensureRulesSettings({ fresh });
  const decision = validateDirectTransfer({ budget: input.budget, soldValue: input.soldValue, boughtValue: input.boughtValue, matchday: input.matchdayNumber, transfersAlreadyMade: input.transfersAlreadyMade });
  if (!decision.ok) return decision;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("complete_direct_transfer", {
    p_gamer_id: input.gamerId, p_matchday_id: input.matchdayId, p_sold_player_id: input.soldPlayerId, p_bought_player_id: input.boughtPlayerId,
    p_sold_value: input.soldValue, p_bought_value: input.boughtValue, p_tax: decision.value.tax, p_resulting_budget: decision.value.resultingBudget,
  });
  if (error?.message?.includes("STALE_TRANSFER")) return { ok: false as const, code: "STALE_TRANSFER" as const, message: "Impossible de finaliser le transfert." };
  if (error) throw new Error("Impossible de finaliser le transfert.");
  return { ok: true as const, value: { transferId: data, ...decision.value } };
}
