import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { ValueChange } from "@/components/team/market-period";

/** What the "Marché" view needs on every team tab: the end of the last executed Mercato and each player's value changes. */
export async function getMarketHistory(playerIds: string[]): Promise<{ lastMercatoAt: string | null; valueHistory: Map<string, ValueChange[]> }> {
  const db = createSupabaseAdminClient();
  const [{ data: lastRun }, { data: valueRows }] = await Promise.all([
    db.from("mercado_runs").select("executed_at").eq("status", "completed").not("executed_at", "is", null).order("executed_at", { ascending: false }).limit(1).maybeSingle(),
    playerIds.length
      ? db.from("player_value_history").select("player_id,previous_value,created_at").eq("value_kind", "marketfoot_value").in("player_id", playerIds).order("created_at")
      : Promise.resolve({ data: [] as { player_id: string; previous_value: number | string; created_at: string }[] }),
  ]);
  const valueHistory = new Map<string, ValueChange[]>();
  for (const row of valueRows ?? []) valueHistory.set(row.player_id, [...(valueHistory.get(row.player_id) ?? []), { at: row.created_at, before: Number(row.previous_value) }]);
  return { lastMercatoAt: lastRun?.executed_at ?? null, valueHistory };
}
