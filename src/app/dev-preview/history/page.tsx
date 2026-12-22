import { notFound } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import type { HistoryRow, LineupPlayer } from "@/data/repositories/performance-repository";
import { HistoryTable } from "@/features/profile/history-table";
import { sidebarFixture } from "../_fixtures";

/** Fixture for the profile "Historique" with a past line-up pitch (open row = J3). */
const p = (name: string, position: LineupPlayer["position"], clubName: string, isStarter: boolean, primes: number, isCaptain = false): LineupPlayer =>
  ({ id: name, name, position, clubId: "club", clubName, value: 12_000_000, isStarter, isCaptain, primes });
const lineup: LineupPlayer[] = [
  p("Ousmane Dembele", "FW", "Paris Saint-Germain", true, 420_000, true), p("Jonathan David", "FW", "Lille OSC", true, 180_000), p("Mason Greenwood", "FW", "Olympique de Marseille", true, -60_000),
  p("Vitinha Ferreira", "MF", "Paris Saint-Germain", true, 120_000), p("Pierre-Emile Hojbjerg", "MF", "Olympique de Marseille", true, 80_000), p("Rayan Cherki", "MF", "Olympique Lyonnais", true, 210_000),
  p("Achraf Hakimi", "DF", "Paris Saint-Germain", true, 150_000), p("Leonardo Balerdi", "DF", "Olympique de Marseille", true, 40_000), p("Nuno Mendes", "DF", "Paris Saint-Germain", true, 100_000), p("Bafode Diakite", "DF", "Lille OSC", true, -20_000),
  p("Lucas Chevalier", "GK", "Lille OSC", true, 100_000),
  p("Brice Samba", "GK", "RC Lens", false, 60_000), p("Marco Bizot", "GK", "Stade Brestois 29", false, 0),
  p("Kevin Danso", "DF", "RC Lens", false, 30_000), p("Theo Sainte-Luce", "DF", "Montpellier HSC", false, -40_000),
  p("Adrien Thomasson", "MF", "RC Lens", false, 90_000), p("Romain Del Castillo", "MF", "Stade Brestois 29", false, 0),
  p("Wesley Said", "FW", "RC Lens", false, 110_000), p("Gaetan Laborde", "FW", "OGC Nice", false, -20_000),
];
const rows: HistoryRow[] = [3, 2, 1].map((day) => ({
  day, rank: 24, rankDelta: day === 3 ? 2 : null, dayRank: 13, starters: 1_760_000, predictions: 0, total: 1_760_000, trophies: [], transfers: [],
  startersDetail: lineup.filter((l) => l.isStarter).map((l) => ({ position: l.position, name: l.name, amount: l.primes })), benchDetail: lineup.filter((l) => !l.isStarter).map((l) => ({ position: l.position, name: l.name, amount: l.primes })),
  bonus: day === 3 ? { id: "cholismo", title: "The Cholismo", image: "cholismo", text: "Au moins 2 joueurs de la compo gagnent 1-0", succeeded: true, amount: 176_000 } : null,
  lineup,
}));

export default function HistoryPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AppShell {...sidebarFixture}>
      <main className="app-page"><div className="gp"><HistoryTable rows={rows} defaultOpen={3} seasonId="00000000-0000-0000-0000-000000000000" gamerId="00000000-0000-0000-0000-000000000000" owner /></div></main>
    </AppShell>
  );
}
