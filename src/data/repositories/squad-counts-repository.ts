import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Client rule (Nov 2026): how many squads hold a player stays hidden until the first transfer window
 * of the current season has ended, i.e. it becomes visible after Matchday 1.
 * The first Mercato is the one before Matchday 2 (docs/MERCATO_CYCLE_PLAN.md): it has ended once its orders are executed, or
 * once a matchday after the first is open, closed or settled. Matchday 1 rows from the older lifecycle (Mercato after the
 * matchday) still count.
 */
export async function squadCountsVisible(): Promise<boolean> {
  const db = createSupabaseAdminClient();
  const { data: season } = await db.from("seasons").select("id").eq("is_current", true).maybeSingle();
  if (!season) return false;
  const { data: days } = await db.from("matchdays").select("number,status,mercato_stage").eq("season_id", season.id);
  return (days ?? []).some((day) =>
    (day.number === 1 && ["updated", "thawed"].includes(day.mercato_stage))
    || (day.number >= 2 && (["open", "closed", "settled"].includes(day.status) || (day.status === "mercado" && day.mercato_stage === "updated"))));
}

/** Squads holding each player (`squads`) and, of those, lineups that start him (`starters`). Hidden counts come back undefined. */
export type SquadCount = { squads: number; starters: number };

export async function getSquadCounts(playerIds: string[]): Promise<{ visible: boolean; get: (playerId: string) => SquadCount | undefined }> {
  const visible = await squadCountsVisible();
  const counts = new Map<string, SquadCount>();
  if (visible && playerIds.length) {
    // Head-only counts per player: a plain row select would be capped at the API's 1 000-row limit.
    const db = createSupabaseAdminClient();
    await Promise.all([...new Set(playerIds)].map(async (playerId) => {
      const [{ count: squads }, { count: starters }] = await Promise.all([
        db.from("squad_members").select("player_id", { count: "exact", head: true }).eq("player_id", playerId),
        db.from("squad_members").select("player_id", { count: "exact", head: true }).eq("player_id", playerId).eq("is_starter", true),
      ]);
      counts.set(playerId, { squads: squads ?? 0, starters: starters ?? 0 });
    }));
  }
  return { visible, get: (playerId) => (visible ? counts.get(playerId) ?? { squads: 0, starters: 0 } : undefined) };
}
