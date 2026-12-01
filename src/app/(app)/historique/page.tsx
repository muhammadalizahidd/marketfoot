import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
/** Visible labels of the ledger event types. The DB key keeps its historical "mercado" spelling; the UI always says "Mercato". */
const labels: Record<string, string> = { initial_allocation: "Allocation initiale", initial_squad: "Création de l’équipe", direct_transfer: "Transfert direct", mercado_execution: "Mercato", prediction_earnings: "Gains pronostics", matchday_settlement: "Règlement de journée", settlement_reversal: "Annulation de règlement" };
/** "Période" filter: the last N days. */
const periods: [string, string][] = [["7", "7 derniers jours"], ["30", "30 derniers jours"], ["90", "90 derniers jours"]];

type Search = { type?: string; day?: string; period?: string };

/** Transaction history (B7): every Budget / Compte bloqué movement, filtered by event type, matchday and period (query params). */
export default async function HistoryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const db = await createSupabaseServerClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/connexion");
  const type = query.type && query.type in labels ? query.type : "";
  const period = periods.some(([id]) => id === query.period) ? query.period! : "";
  const { data: season } = await db.from("seasons").select("id").order("is_current", { ascending: false }).order("starts_on", { ascending: false }).limit(1).maybeSingle();
  const { data: matchdays } = season ? await db.from("matchdays").select("id,number").eq("season_id", season.id).order("number") : { data: [] as { id: string; number: number }[] };
  const matchday = (matchdays ?? []).find((item) => String(item.number) === query.day);

  let ledger = db.from("financial_ledger").select("id,event_type,budget_delta,locked_account_delta,created_at").eq("gamer_id", user.id);
  if (type) ledger = ledger.eq("event_type", type);
  if (matchday) ledger = ledger.eq("matchday_id", matchday.id);
  if (period) ledger = ledger.gte("created_at", new Date(Date.now() - Number(period) * 86_400_000).toISOString());
  const [{ data: finance }, { data: entries, error }] = await Promise.all([db.from("gamer_finances").select("budget,blocked_account").eq("gamer_id", user.id).maybeSingle(), ledger.order("created_at", { ascending: false }).limit(100)]);
  const filtered = Boolean(type || matchday || period);

  return (
    <main className="app-page account-page">
      <header><p className="eyebrow">Compte</p><h1>Historique financier</h1><p>Chaque variation du Budget ou du Compte bloqué est enregistrée ici.</p></header>
      <div className="account-summary"><p><span>Budget</span><b>{euro.format(Number(finance?.budget ?? 0))}</b></p><p><span>Compte bloqué</span><b>{euro.format(Number(finance?.blocked_account ?? 0))}</b></p></div>
      <form className="builder-filters history-filters" method="get" aria-label="Filtrer l’historique">
        <label>Opération<select name="type" defaultValue={type}><option value="">Toutes les opérations</option>{Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Journée<select name="day" defaultValue={matchday ? String(matchday.number) : ""}><option value="">Toutes</option>{(matchdays ?? []).map((item) => <option key={item.id} value={item.number}>J{item.number}</option>)}</select></label>
        <label>Période<select name="period" defaultValue={period}><option value="">Toute la saison</option>{periods.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <div className="history-filter-actions"><button type="submit" className="primary-action">Filtrer</button>{filtered && <Link className="quiet-link" href="/historique">Réinitialiser</Link>}</div>
      </form>
      {error ? <section className="empty-state" role="alert">Historique indisponible.</section> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Opération</th><th>Budget</th><th>Compte bloqué</th></tr></thead>
            <tbody>{(entries ?? []).map((entry) => (
              <tr key={entry.id}>
                <td>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(entry.created_at))}</td>
                <td>{labels[entry.event_type] ?? entry.event_type}</td>
                <td className={Number(entry.budget_delta) >= 0 ? "value-positive" : "value-negative"}>{Number(entry.budget_delta) > 0 ? "+" : ""}{euro.format(Number(entry.budget_delta))}</td>
                <td className={Number(entry.locked_account_delta) >= 0 ? "value-positive" : "value-negative"}>{Number(entry.locked_account_delta) > 0 ? "+" : ""}{euro.format(Number(entry.locked_account_delta))}</td>
              </tr>
            ))}</tbody>
          </table>
          {!entries?.length && <p className="detail-empty">{filtered ? "Aucune opération ne correspond à ces filtres." : "Aucune opération enregistrée."}</p>}
        </div>
      )}
      <Link className="quiet-link" href={`/profil/${user.id}`}>Retour au profil</Link>
    </main>
  );
}
