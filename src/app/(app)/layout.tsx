import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppShell, type SidebarRankingRow } from "@/components/layout/app-shell";
import { getLatestRankings } from "@/data/repositories/ranking-repository";
import { getTopMovers } from "@/data/repositories/players-repository";
import { getDisplayedTrophies } from "@/data/repositories/gamer-repository";
import type { NextMatchTiming } from "@/components/layout/countdown";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { getTeamFreezeTime } from "@/rules/freeze";
import { ensureRulesSettings } from "@/services/rules-settings";
import { recordPresence } from "@/lib/presence";
import { SITE_FROZEN_MESSAGE, siteFrozenReason } from "@/lib/site-state";

/**
 * Sidebar standings (client, 29 Nov): the top 5, then the signed-in manager with the two managers above and the two below,
 * always highlighted. When the two blocks are not contiguous the card shows a gap row between them.
 */
function sidebarWindow(rows: Awaited<ReturnType<typeof getLatestRankings>>, userId: string): SidebarRankingRow[] {
  const toRow = (row: (typeof rows)[number], gapBefore: boolean): SidebarRankingRow => ({ gamerId: row.gamerId, rank: row.rank, delta: row.delta, username: row.username, wealth: row.totalWealth, isMe: row.gamerId === userId, gapBefore });
  const meIndex = rows.findIndex((row) => row.gamerId === userId);
  const picked = new Set<number>([0, 1, 2, 3, 4]);
  if (meIndex >= 0) for (let index = meIndex - 2; index <= meIndex + 2; index++) if (index >= 0) picked.add(index);
  const indexes = [...picked].filter((index) => index < rows.length).sort((x, y) => x - y);
  return indexes.map((index, i) => toRow(rows[index], i > 0 && index !== indexes[i - 1] + 1));
}

type Db = ReturnType<typeof createSupabaseAdminClient>;

/**
 * Header countdown (PRD §1.3, §20.4): the next not-yet-started, non-postponed fixture, and the freeze time of its
 * matchday, i.e. two hours (Barèmes) before that matchday's first kickoff. Null when no match is scheduled.
 */
async function nextMatchTiming(db: Db): Promise<NextMatchTiming | null> {
  const { data: next } = await db.from("matches").select("matchday_id,kickoff_at").eq("is_postponed", false).gt("kickoff_at", new Date().toISOString()).order("kickoff_at").limit(1).maybeSingle();
  if (!next) return null;
  const [{ data: first }] = await Promise.all([
    db.from("matches").select("kickoff_at").eq("matchday_id", next.matchday_id).eq("is_postponed", false).order("kickoff_at").limit(1).maybeSingle(),
    ensureRulesSettings(),
  ]);
  return { kickoffAt: next.kickoff_at, freezeAt: getTeamFreezeTime(new Date(first?.kickoff_at ?? next.kickoff_at)).toISOString() };
}

/** "Mon effectif" (C4): current market value of the manager's squad = sum of the players' MarketFoot values. */
async function squadMarketValue(db: Db, gamerId: string): Promise<number | undefined> {
  const { data: squad } = await db.from("squads").select("id").eq("gamer_id", gamerId).maybeSingle();
  if (!squad) return undefined;
  const { data: members } = await db.from("squad_members").select("player_id").eq("squad_id", squad.id);
  const ids = (members ?? []).map((member) => member.player_id);
  if (!ids.length) return 0;
  const { data: players } = await db.from("players").select("marketfoot_value").in("id", ids);
  return (players ?? []).reduce((sum, player) => sum + Number(player.marketfoot_value ?? 0), 0);
}

export default async function ApplicationLayout({ children }: Readonly<{ children: ReactNode }>) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");
  const db = createSupabaseAdminClient();
  const [{ data: profile }, { data: finances }, { data: ranking }, rankings, movers, trophies, nextMatch, squadValue] = await Promise.all([
    supabase.from("profiles").select("username,avatar_url,banned_at,last_seen_at").eq("id", user.id).maybeSingle(),
    supabase.from("gamer_finances").select("budget,blocked_account").eq("gamer_id", user.id).maybeSingle(),
    supabase.from("ranking_snapshots").select("general_rank,total_wealth").eq("gamer_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    getLatestRankings().catch(() => []),
    getTopMovers().catch(() => ({ buys: [], sells: [], period: "today" as const })),
    getDisplayedTrophies([user.id]).catch(() => new Map<string, string>()),
    nextMatchTiming(db).catch(() => null),
    squadMarketValue(db, user.id).catch(() => undefined),
  ]);
  // A banned manager is signed out at once (the auth ban also blocks the next token refresh).
  if (profile?.banned_at) { await supabase.auth.signOut(); redirect("/connexion?banned=1"); }
  await recordPresence(user.id, profile?.last_seen_at).catch(() => undefined);
  const frozen = await siteFrozenReason().catch(() => null);

  return (
    <AppShell
      username={profile?.username ?? user.email ?? "Mon compte"}
      budget={Number(finances?.budget ?? 0)}
      lockedAccount={Number(finances?.blocked_account ?? 0)}
      rank={ranking?.general_rank}
      wealth={ranking ? Number(ranking.total_wealth) : undefined}
      squadValue={squadValue}
      nextMatch={nextMatch}
      leaderboard={sidebarWindow(rankings, user.id)}
      topBuys={movers.buys}
      topSells={movers.sells}
      moversPeriod={movers.period}
      avatarUrl={profile?.avatar_url}
      trophyImage={trophies.get(user.id) ?? null}
      userId={user.id}
      notice={frozen ? <div className="site-freeze-banner" role="status"><b>Site gelé.</b> {SITE_FROZEN_MESSAGE}</div> : null}
    >
      {children}
    </AppShell>
  );
}
