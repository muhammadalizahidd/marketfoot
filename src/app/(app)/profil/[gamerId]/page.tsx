import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCurrentUserId } from "@/lib/auth/session";
import { getFriendCount, getFriends, getHonours, type FriendPeriod } from "@/data/repositories/gamer-repository";
import { getPerformance } from "@/data/repositories/performance-repository";
import { FriendsView } from "@/features/profile/friends-view";
import { HonoursView } from "@/features/profile/honours-view";
import { PerformanceView } from "@/features/profile/performance-view";
import { ProfileTabs, type ProfileTab } from "@/features/profile/profile-tabs";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profil" };
type Search = { open?: string; tab?: string; season?: string; day?: string; period?: string; sort?: string; dir?: string; q?: string };

export default async function GamerProfilePage({ params, searchParams }: { params: Promise<{ gamerId: string }>; searchParams: Promise<Search> }) {
  const { gamerId } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(gamerId)) notFound();
  const viewer = await getCurrentUserId();
  const owner = viewer === gamerId;
  const tab: ProfileTab = (["performance", "palmares", "amis"] as const).find((item) => item === query.tab && (item !== "amis" || owner)) ?? "performance";
  const performance = await getPerformance(gamerId, query.season, Number(query.day) || undefined, owner);
  if (!performance) notFound();
  const basePath = `/profil/${gamerId}`;
  const friendCount = owner ? await getFriendCount(gamerId) : undefined;
  // Mobile header (Figma "Manager form"): avatar, #rank, total value and Budget tiles. Hidden on desktop, where the sidebar shows them.
  const admin = createSupabaseAdminClient();
  const [{ data: heroProfile }, { data: heroFinance }, { data: allSeasons }, { data: rankedDays }] = await Promise.all([
    admin.from("profiles").select("avatar_url").eq("id", gamerId).maybeSingle(),
    admin.from("gamer_finances").select("budget").eq("gamer_id", gamerId).maybeSingle(),
    admin.from("seasons").select("id,name").order("is_current", { ascending: false }).order("starts_on", { ascending: false }),
    // Season selector (C9): seasons in which this manager was ranked at least once.
    admin.from("ranking_snapshots").select("matchdays!inner(season_id)").eq("gamer_id", gamerId),
  ]);
  const playedSeasons = new Set<string>([performance.seasonId]);
  for (const row of (rankedDays ?? []) as { matchdays: { season_id: string } | { season_id: string }[] | null }[]) {
    for (const day of Array.isArray(row.matchdays) ? row.matchdays : row.matchdays ? [row.matchdays] : []) playedSeasons.add(day.season_id);
  }
  const seasons = (allSeasons ?? []).filter((season) => playedSeasons.has(season.id)).map((season) => ({ id: season.id as string, name: season.name as string }));
  const general = performance.ranks.find((card) => card.metric === "general");
  const generalRank = general?.rank;
  const millions = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;

  let body;
  if (tab === "palmares") {
    body = <HonoursView honours={await getHonours(gamerId)} owner={owner} />;
  } else if (tab === "amis") {
    const period = (["first", "second", "day"] as const).find((item) => item === query.period) ?? "all";
    const day = Number(query.day) || performance.currentDay || 1;
    const search = query.q?.trim().slice(0, 32) || undefined;
    const friends = await getFriends(gamerId, performance.seasonId, period as FriendPeriod, day, query.sort, query.dir === "desc" ? "desc" : "asc", search);
    body = <FriendsView rows={friends.rows} period={period} sort={query.sort} dir={query.dir === "desc" ? "desc" : "asc"} basePath={basePath} day={day} season={query.season ? performance.seasonId : undefined} search={search} seasons={seasons} seasonId={performance.seasonId} />;
  } else {
    body = <PerformanceView data={performance} gamerId={gamerId} owner={owner} openDay={Number(query.open) || undefined} />;
  }
  return (
    <main className="app-page">
      <div className="gp">
        <header className="gp-hero">
          <span className="gp-hero-avatar" aria-hidden="true">{heroProfile?.avatar_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={heroProfile.avatar_url} alt="" /> : performance.username.slice(0, 1).toUpperCase()}</span>
          <div className="gp-hero-body">
            <h1>{performance.username}</h1>
            {generalRank ? <span className="gp-hero-rank">#{generalRank}</span> : null}
            <dl>
              <div><dt>Valeur totale</dt><dd>{general?.value != null ? millions(general.value) : "—"}</dd></div>
              {heroFinance ? <div><dt>Budget</dt><dd>{millions(Number(heroFinance.budget))}</dd></div> : null}
            </dl>
          </div>
        </header>
        <ProfileTabs active={tab} basePath={basePath} seasons={tab === "palmares" ? undefined : seasons} seasonId={performance.seasonId} owner={owner} friends={friendCount} />
        {body}
      </div>
    </main>
  );
}
