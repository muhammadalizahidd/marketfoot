import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type RankingRow = { gamerId: string; username: string; rank: number; /** Places gained since the previous settlement (null on the first one). */ delta: number | null; totalWealth: number; squadValue: number; budget: number; lockedAccount: number; earnings: number };

export async function getLatestRankings(): Promise<RankingRow[]> {
  const supabase = createSupabaseAdminClient();
  const { data: snapshots } = await supabase.from("ranking_leaderboard").select("settlement_id,gamer_id,general_rank,total_wealth,squad_value,budget,locked_account,cumulative_earnings,created_at").order("created_at", { ascending: false }).limit(500);
  const settlementId = snapshots?.[0]?.settlement_id; if (!settlementId) return [];
  const rows = snapshots?.filter((item) => item.settlement_id === settlementId) ?? [];
  const ids = rows.map((row) => row.gamer_id);
  const { data: profiles } = await supabase.from("profiles").select("id,username").in("id", ids);
  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.username]));
  // Previous settlement, for the rank change shown in the sidebar standings.
  const { data: previous } = await supabase.from("ranking_leaderboard").select("settlement_id").neq("settlement_id", settlementId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: before } = previous ? await supabase.from("ranking_leaderboard").select("gamer_id,general_rank").eq("settlement_id", previous.settlement_id).in("gamer_id", ids) : { data: [] as { gamer_id: string; general_rank: number }[] };
  const previousRank = new Map((before ?? []).map((row) => [row.gamer_id, Number(row.general_rank)]));
  return rows.map((row) => ({ gamerId: row.gamer_id, username: names.get(row.gamer_id) ?? "Joueur", rank: row.general_rank, delta: previousRank.has(row.gamer_id) ? previousRank.get(row.gamer_id)! - Number(row.general_rank) : null, totalWealth: Number(row.total_wealth), squadValue: Number(row.squad_value), budget: Number(row.budget), lockedAccount: Number(row.locked_account), earnings: Number(row.cumulative_earnings) })).sort((a, b) => a.rank - b.rank);
}
