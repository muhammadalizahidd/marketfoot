import { notFound, redirect } from "next/navigation";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { one } from "@/lib/supabase/relation";

/** Clean match URL (PRD §26.2): opens the Ligue 1 results view with this match selected. */
export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = createSupabaseAdminClient();
  const { data: match } = await db.from("matches").select("id,matchday_id,matchdays!inner(id,season_id)").eq("id", id).maybeSingle();
  const day = one(match?.matchdays);
  if (!match || !day) notFound();
  redirect(`/ligue-1?${new URLSearchParams({ season: day.season_id, day: match.matchday_id, view: "results", match: match.id })}`);
}
