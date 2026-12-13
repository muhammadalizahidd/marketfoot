import { notFound } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { TransferManager, type MercadoOrderView } from "@/features/transfers/transfer-manager";
import { members, sidebarFixture } from "../_fixtures";

const order = (id: string, position: string, sold: [string, string, number], bought: [string, string, number], status = "pending"): MercadoOrderView => {
  const tax = Math.round(bought[2] * 0.08); const commission = 100_000;
  return { id, status, position, sold: sold[0], soldClub: sold[1], soldValue: sold[2], bought: bought[0], boughtClub: bought[1], boughtValue: bought[2], tax, commission, estimatedCost: sold[2] - bought[2] - tax - commission };
};

/** Development-only fixture of the Figma "Team Page - Transfert MERCATO" frame: the order book during an open Mercato. */
export default async function Preview({ searchParams }: { searchParams: Promise<{ vue?: string; stage?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { vue, stage = "open" } = await searchParams;
  const orders = [
    order("o1", "DF", ["Dylan Cornelius", "Olympique de Marseille", 3_510_000], ["Nuno Mendes", "Paris Saint-Germain", 11_890_000]),
    order("o2", "FW", ["Khvicha Kvaratskhelia", "Olympique de Marseille", 3_510_000], ["Mamadou Abline", "AS Monaco", 6_520_000]),
    order("o3", "MF", ["Pierre Haidara", "RC Lens", 8_650_000], ["Joao Neves", "Paris Saint-Germain", 14_220_000]),
  ].map((o) => (stage === "updated" ? { ...o, status: "executed", outcome: "executed" as const, finalDelta: o.estimatedCost - 10_000 } : o));
  return (
    <AppShell {...sidebarFixture}>
      <main className="app-page" style={{ minHeight: 0 }}>
        <TransferManager
          members={members.map((m) => ({ ...m, clubId: m.clubId ?? "" }))}
          catalogue={[]}
          mode="mercado"
          matchdayNumber={15}
          currentBudget={22_100_000}
          transfersAlreadyMade={orders.length}
          orders={orders}
          windowClosed={stage !== "open"}
          windowClosesAt="2026-12-15T19:00:00Z"
          mercatoStage={stage}
          impactPerOrder={10_000}
          initialView={vue === "ordre" ? "ordre" : vue === "carnet" ? "carnet" : null}
        />
      </main>
    </AppShell>
  );
}
