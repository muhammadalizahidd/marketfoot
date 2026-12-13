import { ensureRulesSettings } from "@/services/rules-settings";
import { getSquadCounts } from "@/data/repositories/squad-counts-repository";
import Link from "next/link";
import { redirect } from "next/navigation";
import { frozenClubs, nextLockAt } from "@/rules/freeze";
import { RefreshAt } from "@/components/refresh-at";
import { getTransferTaxRate } from "@/rules/transfers";
import { one } from "@/lib/supabase/relation";
import { getCurrentUserId } from "@/lib/auth/session";
import { getMySquad } from "@/data/repositories/squad-repository";
import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  TransferManager,
  type TransferMember,
  type CataloguePlayer,
  type MercadoOrderView,
} from "@/features/transfers/transfer-manager";

export default async function TransfersPage() {
  await ensureRulesSettings();
  const userId = await getCurrentUserId();
  if (!userId) redirect("/connexion");

  const squad = await getMySquad(userId);
  if (!squad) {
    return (
      <main className="app-page">
        <section className="empty-state">
          <h1>Votre équipe n’est pas encore créée</h1>
          <p>Composez votre effectif de 19 joueurs pour commencer.</p>
          <Link className="primary-action" href="/onboarding">
            Créer mon équipe
          </Link>
        </section>
      </main>
    );
  }

  const supabase = await createSupabaseServerClient();
  const db = createSupabaseAdminClient();

  // Load finance, matchday, catalogue, orders
  const [
    { data: finances },
    { data: matchday },
    { data: catalogueRaw },
  ] = await Promise.all([
    supabase.from("gamer_finances").select("budget").eq("gamer_id", userId).maybeSingle(),
    supabase.from("matchdays").select("id, number, status, mercato_stage, mercato_closes_at").in("status", ["open", "mercado"]).order("number").limit(1).maybeSingle(),
    supabase.from("players").select("id, first_name, last_name, position, marketfoot_value, club_id, clubs(name)").eq("is_active", true).order("marketfoot_value", { ascending: false }),
  ]);

  // Per-player freeze (client, 13 Dec): only clubs whose kickoff is within 2 h, or already played, are locked.
  const now = new Date();
  const { data: fixtures } = matchday
    ? await db.from("matches").select("home_club_id,away_club_id,kickoff_at,is_postponed").eq("matchday_id", matchday.id)
    : { data: [] };
  const frozen = frozenClubs(fixtures ?? [], now);

  // Quota (PRD §8.1, client 11 Dec): 4 between two matchdays, Mercato orders and direct transfers together. Both carry the
  // matchday they prepare, so one count covers the Mercato window and the free transfers after it.
  let transfersAlreadyMade = 0;
  if (squad && matchday) {
    const [{ count: directs }, { count: placed }] = await Promise.all([
      supabase.from("direct_transfers").select("id", { count: "exact", head: true }).eq("squad_id", squad.id).eq("matchday_id", matchday.id).eq("status", "completed"),
      supabase.from("mercado_orders").select("id", { count: "exact", head: true }).eq("squad_id", squad.id).eq("matchday_id", matchday.id).in("status", ["pending", "executed"]),
    ]);
    transfersAlreadyMade = (directs ?? 0) + (placed ?? 0);
  }
  // Between a played matchday and the next Mercato nothing is possible: show when the next Mercato is planned.
  const { data: nextWindow } = matchday ? { data: null } : await supabase.from("matchdays").select("mercato_opens_at").eq("status", "draft").not("mercato_opens_at", "is", null).order("number").limit(1).maybeSingle();

  // Mercado orders history
  const { data: ordersRaw } = squad
    ? await supabase
        .from("mercado_orders")
        .select("id,status,created_at,sold_player_id,bought_player_id,sold:players!mercado_orders_sold_player_id_fkey(first_name,last_name),bought:players!mercado_orders_bought_player_id_fkey(first_name,last_name)")
        .eq("squad_id", squad.id)
        .eq("matchday_id", matchday?.id ?? "00000000-0000-0000-0000-000000000000")
        .order("created_at", { ascending: false })
        .limit(6)
    : { data: [] };

  const ownedIds = new Set(squad.squad_members?.map((m) => m.player_id) ?? []);

  // How many squads hold / start each of my players (the "Effectifs" display mode; hidden before the end of the first Mercato).
  const counts = await getSquadCounts([...ownedIds]);

  const members: TransferMember[] = (squad.squad_members ?? []).map((m) => ({
    id: m.player_id,
    name: `${one(m.players)?.first_name ?? ""} ${one(m.players)?.last_name ?? ""}`.trim(),
    position: one(m.players)?.position ?? "—",
    value: Number(one(m.players)?.marketfoot_value ?? m.acquired_value),
    isStarter: m.is_starter,
    isCaptain: m.is_captain,
    frozen: frozen.has(one(m.players)?.club_id ?? ""),
    clubName: one(one(m.players)?.clubs)?.name ?? "",
    clubId: one(m.players)?.club_id ?? "",
    acquiredValue: Number(m.acquired_value),
    owners: counts.get(m.player_id)?.squads,
    starters: counts.get(m.player_id)?.starters,
  }));

  const catalogue: CataloguePlayer[] = (catalogueRaw ?? []).map((p) => ({
    id: p.id,
    name: `${p.first_name} ${p.last_name}`.trim(),
    position: p.position,
    club: one(p.clubs)?.name ?? "",
    clubId: p.club_id,
    value: Number(p.marketfoot_value),
    owned: ownedIds.has(p.id),
    frozen: frozen.has(p.club_id),
  }));

  const orders: MercadoOrderView[] = (ordersRaw ?? []).map((o) => ({
    id: o.id,
    status: o.status,
    sold: `${one(o.sold)?.first_name ?? ""} ${one(o.sold)?.last_name ?? ""}`.trim(),
    bought: `${one(o.bought)?.first_name ?? ""} ${one(o.bought)?.last_name ?? ""}`.trim(),
    soldId: o.sold_player_id,
    boughtId: o.bought_player_id,
  }));

  return (
    <main className="app-page" style={{ padding: 0 }}>
      <RefreshAt at={nextLockAt(fixtures ?? [], now)} />
      <TransferManager
        members={members}
        catalogue={catalogue}
        mode={matchday?.status === "open" || matchday?.status === "mercado" ? matchday.status : null}
        matchdayNumber={matchday?.number ?? 1}
        matchdayId={matchday?.id ?? null}
        currentBudget={Number(finances?.budget ?? 0)}
        transfersAlreadyMade={transfersAlreadyMade}
        orders={orders}
        taxRates={{ direct: getTransferTaxRate(matchday?.number ?? 1, "direct"), mercado: getTransferTaxRate(matchday?.number ?? 1, "mercado") }}
        windowClosed={matchday?.status === "mercado" && (matchday.mercato_stage !== "open" || (!!matchday.mercato_closes_at && new Date(matchday.mercato_closes_at) <= new Date()))}
        windowClosesAt={matchday?.status === "mercado" ? matchday.mercato_closes_at : null}
        nextWindowOpensAt={nextWindow?.mercato_opens_at && new Date(nextWindow.mercato_opens_at) > new Date() ? nextWindow.mercato_opens_at : null}
      />
    </main>
  );
}
