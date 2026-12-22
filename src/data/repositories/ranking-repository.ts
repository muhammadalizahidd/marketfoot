import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type RankingRow = { gamerId: string; username: string; avatarUrl: string | null; rank: number; /** Places gained since the previous settlement (null on the first one). */ delta: number | null; /** Value of the 19 players + budget (+ any blocked money), as of now. */ totalWealth: number; squadValue: number; budget: number; lockedAccount: number };

type Raw = { gamer_id: string; username: string; avatar_url: string | null; rank: number | string; prev_rank: number | string | null; total_wealth: number | string; squad_value: number | string; budget: number | string; locked_account: number | string };

/** The general ranking as of now (SQL current_standings): empty until a matchday of the season is settled. */
export async function getLatestRankings(limit?: number): Promise<RankingRow[]> {
  const query = createSupabaseAdminClient().rpc("current_standings").order("rank");
  const { data, error } = await (limit ? query.limit(limit) : query);
  if (error) throw error;
  return ((data ?? []) as Raw[]).map((row) => ({
    gamerId: row.gamer_id, username: row.username, avatarUrl: row.avatar_url, rank: Number(row.rank), delta: row.prev_rank === null ? null : Number(row.prev_rank) - Number(row.rank),
    totalWealth: Number(row.total_wealth), squadValue: Number(row.squad_value), budget: Number(row.budget), lockedAccount: Number(row.locked_account),
  }));
}
