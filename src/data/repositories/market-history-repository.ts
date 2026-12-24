import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { ValueChange } from "@/components/team/market-period";

/** Value changes made by managers buying and selling, and their reversals. Match primes, imports and admin edits are not the market. */
export const marketReasons = ["mercado_demand", "mercado_reversal", "direct_sale", "direct_purchase", "direct_sale_reversal", "direct_purchase_reversal"];

/** What the "Marché" view needs on every team tab: the end of the last executed Mercato and each player's market changes. */
export async function getMarketHistory(playerIds: string[], squadId: string): Promise<{ lastMercatoAt: string | null; valueHistory: Map<string, ValueChange[]> }> {
  const db = createSupabaseAdminClient();
  const [{ data: lastRun }, { data: valueRows }, { data: members }] = await Promise.all([
    db.from("mercado_runs").select("executed_at").eq("status", "completed").not("executed_at", "is", null).order("executed_at", { ascending: false }).limit(1).maybeSingle(),
    playerIds.length
      ? db.from("player_value_history").select("player_id,previous_value,next_value,reason,created_at").eq("value_kind", "marketfoot_value").in("reason", marketReasons).in("player_id", playerIds).order("created_at")
      : Promise.resolve({ data: [] as { player_id: string; previous_value: number | string; next_value: number | string; reason: string; created_at: string }[] }),
    db.from("squad_members").select("player_id,acquired_at,acquired_value").eq("squad_id", squadId),
  ]);
  const acquiredAt = new Map((members ?? []).map((row) => [row.player_id as string, Date.parse(row.acquired_at)]));
  const paid = new Map((members ?? []).map((row) => [row.player_id as string, Number(row.acquired_value)]));
  const valueHistory = new Map<string, ValueChange[]>();
  for (const row of valueRows ?? []) {
    const at = Date.parse(row.created_at), bought = acquiredAt.get(row.player_id) ?? Infinity;
    // A purchase and its value change share one timestamp. A free transfer is paid before the change, so it counts;
    // a Mercato purchase is paid at a price that already holds half of it, so only the rest was gained by the buyer.
    const delta = Number(row.next_value) - Number(row.previous_value);
    const ownedDelta = at > bought || (at === bought && row.reason === "direct_purchase") ? delta : at === bought ? Number(row.next_value) - (paid.get(row.player_id) ?? Number(row.next_value)) : 0;
    valueHistory.set(row.player_id, [...(valueHistory.get(row.player_id) ?? []), { at: row.created_at, delta, ownedDelta }]);
  }
  return { lastMercatoAt: lastRun?.executed_at ?? null, valueHistory };
}
