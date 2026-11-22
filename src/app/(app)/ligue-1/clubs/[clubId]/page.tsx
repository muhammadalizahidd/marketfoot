import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ClubProfile, type ClubSort } from "@/components/club/club-profile";
import { getClubProfile } from "@/data/repositories/club-repository";
import { getPlayerQuick } from "@/features/players/quick-actions";

export const metadata: Metadata = { title: "Club" };
const sorts: ClubSort[] = ["matches", "starters", "goals", "ownGoals", "assists", "penalties", "penaltiesMissed", "yellow", "red", "squads", "value"];
const positionName: Record<string, string> = { G: "Gardien", D: "Défenseur", M: "Milieu", A: "Attaquant" };

export default async function ClubPage({ params, searchParams }: { params: Promise<{ clubId: string }>; searchParams: Promise<{ sort?: string; all?: string; apercu?: string }> }) {
  const { clubId } = await params;
  const query = await searchParams;
  const data = await getClubProfile(clubId);
  if (!data) notFound();
  const sort = sorts.find((item) => item === query.sort);
  // Eye icon → quick profile drawer (PRD §26.1), only for a player of this club.
  const row = query.apercu ? data.rows.find((item) => item.id === query.apercu) : undefined;
  const quick = row ? {
    player: { id: row.id, name: row.name, clubName: data.club.name, clubId, position: positionName[row.position] ?? row.position, value: row.value, owners: row.squads ?? undefined },
    stats: await getPlayerQuick(row.id),
  } : undefined;
  return <main className="app-page"><ClubProfile clubId={clubId} clubName={data.club.name} rows={data.rows} fixtures={data.fixtures} sort={sort} showAll={query.all === "1"} quick={quick} /></main>;
}
