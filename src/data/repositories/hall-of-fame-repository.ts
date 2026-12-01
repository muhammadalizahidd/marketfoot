import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getJerseyImage } from "@/lib/jersey-map";
import type { HofCategory, HofGroup, HofRecord, HofScope } from "@/components/hall-of-fame/hall-of-fame";

/**
 * One row of public.hall_of_fame (migration 202612010040): every category is aggregated, ranked and cut to the
 * top 10 (+ the viewer's best entry) in SQL, so no read is truncated by the API row cap.
 */
type HofRow = {
  category: string; rank: number; entity_id: string; gamer_id: string | null; username: string | null; avatar_url: string | null;
  first_name: string | null; last_name: string | null; club_name: string | null; season_name: string; matchday_number: number | null; amount: number | string; is_me: boolean;
};

/** "J22 - 24/25": matchday number and the short form of the season name ("2024/2025" -> "24/25"). */
function periodLabel(number: number | null, season: string): string {
  const years = season.match(/(\d{2,4})\D+(\d{2,4})/);
  const short = years ? `${years[1].slice(-2)}/${years[2].slice(-2)}` : season;
  return number === null ? short : `J${number} - ${short}`;
}

/** SQL category key for a page tab. B13 (players' Mercato record) only needs a new key here and in the SQL function. */
const categoryKey = (group: HofGroup, category: HofCategory): string | null => {
  const keys: Record<HofGroup, Partial<Record<HofCategory, string>>> = {
    managers: { perfs: "managers.perfs", banc: "managers.banc", mercato: "managers.mercato" },
    joueurs: { perfs: "joueurs.perfs", achats: "joueurs.achats", ventes: "joueurs.ventes" },
  };
  return keys[group][category] ?? null;
};

/** Player display name, as each category printed it before A8 ("T. Name" for primes; no ". " when there is no first name for Mercato counts). */
function playerName(key: string, row: HofRow): string {
  const initial = row.first_name?.[0];
  if (key === "joueurs.perfs") return `${initial ?? ""}. ${row.last_name ?? ""}`.trim();
  return `${initial ? `${initial}. ` : ""}${row.last_name ?? ""}`.trim();
}

/**
 * Records for one Hall of Fame category: podium + top 10, then the viewer's own entry when it is outside the top 10.
 */
export async function getHallOfFame(group: HofGroup, category: HofCategory, scope: HofScope, userId?: string): Promise<HofRecord[]> {
  const key = categoryKey(group, category);
  if (!key) return [];
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("hall_of_fame", { p_scope: scope, p_season: null, p_viewer: userId ?? null, p_category: key });
  if (error) throw error;
  const unit = key === "joueurs.achats" ? "achats" : key === "joueurs.ventes" ? "ventes" : "money";
  return ((data ?? []) as HofRow[]).map((row): HofRecord => {
    const amount = Number(row.amount);
    const isManager = row.gamer_id !== null;
    const jersey = !isManager && row.club_name ? getJerseyImage(row.club_name) : undefined;
    const avatar = isManager ? row.avatar_url ?? null : null;
    return {
      rank: Number(row.rank), name: isManager ? row.username ?? "Joueur" : playerName(key, row), avatar: avatar ?? jersey ?? undefined, kind: jersey && !avatar ? "jersey" : undefined,
      gamerId: row.gamer_id ?? undefined, period: periodLabel(row.matchday_number, row.season_name), amount, isMe: Boolean(userId && row.is_me),
      label: unit === "money" ? undefined : `${amount} ${unit === "achats" ? (amount > 1 ? "achats" : "achat") : amount > 1 ? "ventes" : "vente"}`,
    };
  });
}
