import "server-only";
import { ensureRulesSettings } from "@/services/rules-settings";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateMercadoOrder } from "@/rules";

type MercadoOrderInput = { squadId: string; matchdayId: string; matchdayNumber: number; soldPlayerId: string; boughtPlayerId: string; soldValue: number; boughtValue: number; budget: number; pendingOrdersNet: number; transfersAlreadyMade: number };

/**
 * The database recomputes the tax and the commission from the live Barèmes and raises STALE_ORDER on any difference. This
 * process caches the Barèmes for a few seconds, so a STALE_ORDER right after a Barèmes change is retried once with fresh settings.
 */
export async function submitMercadoOrder(input: MercadoOrderInput) {
  let result = await attempt(input, false);
  if (!result.ok && result.code === "STALE_ORDER") result = await attempt(input, true);
  if (!result.ok && result.code === "STALE_ORDER") throw new Error("Impossible d’enregistrer l’ordre Mercato.");
  return result;
}

async function attempt(input: MercadoOrderInput, fresh: boolean) {
  await ensureRulesSettings({ fresh });
  const decision = validateMercadoOrder({ budget: input.budget, pendingOrdersNet: input.pendingOrdersNet, soldValue: input.soldValue, boughtValue: input.boughtValue, matchday: input.matchdayNumber, transfersAlreadyMade: input.transfersAlreadyMade });
  if (!decision.ok) return decision;
  const admin = createSupabaseAdminClient();
  const { data: squad } = await admin.from("squads").select("gamer_id").eq("id", input.squadId).single();
  if (!squad) throw new Error("Équipe introuvable.");
  const { data, error } = await admin.rpc("submit_mercado_order", {
    p_gamer: squad.gamer_id, p_day: input.matchdayId, p_sold: input.soldPlayerId, p_bought: input.boughtPlayerId,
    p_sold_value: input.soldValue, p_bought_value: input.boughtValue, p_tax: decision.value.tax, p_commission: decision.value.fixedCommission,
  });
  if (error?.message?.includes("STALE_ORDER")) return { ok: false as const, code: "STALE_ORDER" as const, message: "Impossible d’enregistrer l’ordre Mercato." };
  if (error) throw new Error("Impossible d’enregistrer l’ordre Mercato.");
  return { ok: true as const, value: { orderId: data, ...decision.value } };
}
