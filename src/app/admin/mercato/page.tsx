import { ActionForm, ConfirmAction, Modal } from "@/components/admin/client";
import { Chip, PageHeader, PhaseStepper, TableFooter, href, pageParam, type Tone } from "@/components/admin/ui";
import { formatCompactEuro, formatDateTime } from "@/lib/admin/format";
import { getJerseyImage } from "@/lib/jersey-map";
import { one } from "@/lib/supabase/relation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { cancelFreeTransfer, cancelMercadoOrderAdmin, extendMercato, freezeMercato, openMercato, reopenMercato, rollbackMercato, setMercatoMode, thawSite, updateMercatoValues } from "@/features/admin/mercato-actions";
import { readCycle } from "@/services/transfers/mercato-cycle";
import { applyMercadoValueChange, calculateMercadoPrice } from "@/rules";
import { ensureRulesSettings } from "@/services/rules-settings";
import { buildMercadoReview } from "@/services/transfers/mercado-execution-service";

const PER_PAGE = 10;
const weekday = (iso?: string | null) => iso ? new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)).replace(".", "").toUpperCase().replace(/(\w+)\s(\d+)/, "$1 $2") : undefined;
const orderTone: Record<string, Tone> = { pending: "warn", executed: "ok", cancelled: "off", rejected: "bad", completed: "ok" };
const orderLabel: Record<string, string> = { pending: "En attente", executed: "Validé", cancelled: "Annulé", rejected: "Rejeté", completed: "Validé" };
const stageToStep: Record<string, string> = { open: "open", frozen: "frozen", updated: "updated", thawed: "thawed", idle: "thawed" };

export default async function MercatoPage({ searchParams }: { searchParams: Promise<{ page?: string; annules?: string }> }) {
  const query = await searchParams;
  const page = pageParam(query.page);
  // A cancelled order never happened for the game (client, 15 Dec): hidden unless the admin asks to see it.
  const showCancelled = query.annules === "1";
  const db = createSupabaseAdminClient();
  // The Mercato is the window BEFORE a matchday (docs/MERCATO_CYCLE_PLAN.md): "live" is the matchday whose Mercato runs.
  const cycle = await readCycle(db);
  const live = cycle.live;
  const target = live ?? cycle.next?.day ?? cycle.waiting?.day ?? cycle.open ?? null;
  const stage = live ? live.mercato_stage : "idle";
  const planned = live ? { opensAt: live.mercato_opens_at, closesAt: live.mercato_closes_at, thawAt: live.thaw_at } : cycle.next?.window ?? (cycle.open ? { opensAt: cycle.open.mercato_opens_at, closesAt: cycle.open.mercato_closes_at, thawAt: cycle.open.thaw_at } : null);
  const { data: site } = await db.from("site_state").select("scheduler_tick_at,scheduler_note").eq("id", true).single();
  const mode = target ? cycle.mode(target) : "auto";
  const tickAge = site?.scheduler_tick_at ? Date.now() - new Date(site.scheduler_tick_at).getTime() : null;

  const steps = [
    { id: "open", label: "Ouverture mercato", when: weekday(planned?.opensAt) },
    { id: "frozen", label: "Fermeture mercato", when: weekday(planned?.closesAt) },
    { id: "updated", label: "Exécution des ordres & valeurs", when: weekday(planned?.closesAt) },
    { id: "thawed", label: "Transferts directs", when: weekday(planned?.thawAt) },
  ];
  const nextAuto = mode !== "auto" ? null
    : live && stage === "open" ? `Fermeture automatique ${weekday(live.mercato_closes_at) ?? "—"}`
    : live && stage === "frozen" ? "Exécution automatique des ordres au prochain passage du planificateur"
    : live && stage === "updated" ? `Transferts directs automatiques ${weekday(live.thaw_at) ?? "au prochain passage"}`
    : cycle.next ? `Ouverture automatique du mercato avant J${cycle.next.day.number} ${weekday(cycle.next.window?.opensAt) ?? "(horaire à saisir)"}`
    : cycle.waiting ? `Mercato avant J${cycle.waiting.day.number} : en attente du règlement de J${cycle.waiting.previous.number}`
    : null;

  let body: React.ReactNode = null;
  let actions: React.ReactNode = null;

  if (live && stage === "open") {
    const { data: orders, count } = await db.from("mercado_orders").select("id,status,created_at,sold:players!mercado_orders_sold_player_id_fkey(first_name,last_name,club_id),bought:players!mercado_orders_bought_player_id_fkey(first_name,last_name),squads(name,gamer_id)", { count: "exact" }).eq("matchday_id", live.id).in("status", showCancelled ? ["pending", "executed", "rejected", "cancelled"] : ["pending", "executed", "rejected"]).order("created_at", { ascending: false }).range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
    const rank = new Map<string, number>(); // order index per squad, oldest first
    const { data: all } = await db.from("mercado_orders").select("id,squad_id,created_at").eq("matchday_id", live.id).neq("status", "cancelled").order("created_at");
    const seen = new Map<string, number>();
    for (const order of all ?? []) { const n = (seen.get(order.squad_id) ?? 0) + 1; seen.set(order.squad_id, n); rank.set(order.id, n); }
    actions = <>
      <Modal size="sm" triggerClassName="ad-btn ad-btn--ghost" trigger="Prolonger" title="Prolonger le mercato">
        <ActionForm action={extendMercato} submitLabel="Prolonger" toast><input type="hidden" name="matchdayId" value={live.id} /><label className="ad-field"><span>Durée supplémentaire (heures)</span><input className="ad-input" type="number" name="hours" defaultValue={1} min={0.5} max={72} step={0.5} /></label></ActionForm>
      </Modal>
      <ConfirmAction action={freezeMercato} fields={{ matchdayId: live.id }} small={false} variant="primary" label="Fermer le mercato" message="Fermer le mercato maintenant ? Plus aucun ordre ne pourra être placé ni annulé. Le reste du site (composition, capitaine, bonus, pronostics) reste ouvert." confirmLabel="Fermer le mercato" />
    </>;
    body = <>
      <div className="ad-table-scroll"><table className="ad-table">
        <thead><tr><th>Manager</th><th>Ordre</th><th>Sortant</th><th>Entrant</th><th>Statut</th><th>Date</th><th /></tr></thead>
        <tbody>
          {(orders ?? []).map((order) => {
            const sold = one(order.sold); const bought = one(order.bought); const squad = one(order.squads);
            return <tr key={order.id}><td>{squad?.name}</td><td>{rank.get(order.id) ?? "—"}/4</td><td>{sold?.first_name?.[0]}. {sold?.last_name}</td><td>{bought?.first_name?.[0]}. {bought?.last_name}</td><td><Chip tone={orderTone[order.status]}>{orderLabel[order.status] ?? order.status}</Chip></td><td>{formatDateTime(order.created_at)}</td>
              <td className="ad-actions">{order.status === "pending" && <ConfirmAction action={cancelMercadoOrderAdmin} fields={{ orderId: order.id }} label="Annuler" message="Annuler cet ordre ? Le manager récupère un emplacement." confirmLabel="Annuler l’ordre" />}</td></tr>;
          })}
          {!orders?.length && <tr><td colSpan={7} className="ad-empty">Aucun ordre pour le moment.</td></tr>}
        </tbody>
      </table></div>
      <TableFooter page={page} perPage={PER_PAGE} total={count ?? 0} hrefFor={(next) => href("/admin/mercato", { page: next, ...(showCancelled ? { annules: "1" } : {}) })} />
      <p className="ad-muted" style={{ fontSize: 12 }}><a href={href("/admin/mercato", showCancelled ? {} : { annules: "1" })}>{showCancelled ? "Masquer les ordres annulés" : "Afficher les ordres annulés"}</a></p>
    </>;
  } else if (live && (stage === "frozen" || stage === "updated")) {
    const rows = await valueRows(db, live.id, stage);
    if (stage === "frozen") actions = <>
      <Modal size="sm" triggerClassName="ad-btn ad-btn--ghost" trigger="Réouvrir le mercato" title="Réouvrir le mercato">
        <ActionForm action={reopenMercato} submitLabel="Réouvrir" toast><input type="hidden" name="matchdayId" value={live.id} /><label className="ad-field"><span>Nouvelle durée (heures)</span><input className="ad-input" type="number" name="hours" defaultValue={1} min={0.5} max={72} step={0.5} /></label></ActionForm>
      </Modal>
      <ConfirmAction action={updateMercatoValues} fields={{ matchdayId: live.id }} small={false} variant="primary" label="Exécuter les ordres" message="Exécuter les ordres, mettre à jour les budgets et les valeurs des joueurs ? Vous pourrez encore annuler cette étape." confirmLabel="Exécuter" />
    </>;
    else actions = <>
      <ConfirmAction action={rollbackMercato} fields={{ matchdayId: live.id }} small={false} variant="danger" label="Annuler le mercato" message="Annuler la mise à jour ? Les ordres redeviennent en attente, les budgets et les valeurs sont rétablis." confirmLabel="Annuler le mercato" />
      <ConfirmAction action={thawSite} fields={{ matchdayId: live.id }} small={false} variant="primary" label="Ouvrir les transferts directs" message="Ouvrir les transferts directs ? Cette étape clôture le mercato : il ne pourra plus être annulé." confirmLabel="Ouvrir" />
    </>;
    body = <>
      {"error" in rows ? <p className="ad-note ad-note--err" style={{ margin: 16 }} role="alert">{rows.error}</p> : (
        <div className="ad-table-scroll"><table className="ad-table">
          <thead><tr><th>Joueur</th><th>Valeur avant</th><th>Achats</th><th>Ventes</th><th>Effectif initial</th><th>Variation</th><th>Valeur après</th><th>Prix mercato</th></tr></thead>
          <tbody>
            {rows.list.map((row) => <tr key={row.id}><td><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>{/* eslint-disable-next-line @next/next/no-img-element */}<img className="ad-crest" src={getJerseyImage(row.club)} alt="" />{row.name}</span></td><td>{formatCompactEuro(row.before)}</td><td>{row.purchases}</td><td>{row.sales}</td><td>{row.initial}</td><td>{row.delta > 0 ? "+" : ""}{formatCompactEuro(row.delta)}</td><td>{formatCompactEuro(row.after)}</td><td>{formatCompactEuro(row.price)}</td></tr>)}
            {!rows.list.length && <tr><td colSpan={8} className="ad-empty">Aucun ordre : aucune valeur ne change.</td></tr>}
          </tbody>
        </table></div>
      )}
    </>;
  } else {
    actions = cycle.next
      ? <ConfirmAction action={openMercato} fields={{ n: "1" }} small={false} variant="primary" label="Ouvrir le mercato" message={`Ouvrir maintenant le mercato avant la journée ${cycle.next.day.number} ? Les managers pourront placer jusqu’à 4 ordres (transferts directs fermés pendant le mercato).`} confirmLabel="Ouvrir" />
      : <span className="ad-muted">{cycle.waiting ? `Réglez la journée ${cycle.waiting.previous.number} pour ouvrir le mercato avant la journée ${cycle.waiting.day.number}.` : cycle.open ? `Journée ${cycle.open.number} ouverte : transferts directs en cours.` : "Créez la journée suivante dans Saisie."}</span>;
    const { data: transfers, count } = await db.from("direct_transfers").select("id,status,created_at,matchday_id,sold:players!direct_transfers_sold_player_id_fkey(first_name,last_name),bought:players!direct_transfers_bought_player_id_fkey(first_name,last_name),squads(name)", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
    const { data: counts } = await db.from("direct_transfers").select("squad_id,matchday_id,created_at,id").eq("status", "completed").order("created_at");
    const nth = new Map<string, number>(); const perKey = new Map<string, number>();
    const { data: sq } = await db.from("direct_transfers").select("id,squad_id,matchday_id");
    const keyOf = new Map((sq ?? []).map((t) => [t.id, `${t.squad_id}:${t.matchday_id}`]));
    for (const t of counts ?? []) { const key = keyOf.get(t.id) ?? ""; const n = (perKey.get(key) ?? 0) + 1; perKey.set(key, n); nth.set(t.id, n); }
    body = <>
      <div className="ad-table-scroll"><table className="ad-table">
        <thead><tr><th>Date</th><th>Manager</th><th>Transfert</th><th>Sortant</th><th>Entrant</th><th>Statut</th><th /></tr></thead>
        <tbody>
          {(transfers ?? []).map((t) => <tr key={t.id}><td>{formatDateTime(t.created_at)}</td><td>{one(t.squads)?.name}</td><td>{nth.get(t.id) ? `${nth.get(t.id)}/4` : "—"}</td><td>{one(t.sold)?.first_name?.[0]}. {one(t.sold)?.last_name}</td><td>{one(t.bought)?.first_name?.[0]}. {one(t.bought)?.last_name}</td><td><Chip tone={orderTone[t.status]}>{orderLabel[t.status] ?? t.status}</Chip></td>
            <td className="ad-actions">{t.status === "completed" && <ConfirmAction action={cancelFreeTransfer} fields={{ transferId: t.id }} label="Annuler" message="Annuler ce transfert libre ? L’équipe, le budget et les valeurs sont rétablis." confirmLabel="Annuler le transfert" />}</td></tr>)}
          {!transfers?.length && <tr><td colSpan={7} className="ad-empty">Aucun transfert libre.</td></tr>}
        </tbody>
      </table></div>
      <TableFooter page={page} perPage={PER_PAGE} total={count ?? 0} hrefFor={(next) => href("/admin/mercato", { page: next })} />
    </>;
  }

  return (
    <main>
      <PageHeader title="Mercato" actions={<>{target && <Chip tone="info">{live || cycle.next || cycle.waiting ? `Avant J${target.number}` : `J${target.number}`}</Chip>}<Chip tone={mode === "auto" ? "ok" : "warn"}>{mode === "auto" ? "Automatique" : "Manuel"}</Chip></>} />
      <div className="ad-card" style={{ padding: "12px 20px", marginBottom: 16, display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
        <div className="ad-stack" style={{ gap: 4 }}>
          <span>{nextAuto ?? (mode === "manual" ? "Mode manuel : chaque étape se fait avec les boutons ci-dessous." : "Aucune étape automatique en attente.")}</span>
          <span className="ad-muted" style={{ fontSize: 12 }}>
            {tickAge === null ? "Le planificateur n’a encore jamais tourné (CRON_SECRET et tâche planifiée du serveur requis)." : `Dernier passage du planificateur : ${formatDateTime(site?.scheduler_tick_at)}${tickAge > 15 * 60_000 ? " — en retard : vérifiez la tâche planifiée du serveur." : ""}`}
            {site?.scheduler_note ? ` · ${site.scheduler_note}` : ""}
          </span>
        </div>
        {target && <ActionForm action={setMercatoMode} className="ad-inline-form" submitLabel="Appliquer" submitClassName="ad-btn ad-btn--ghost ad-btn--sm">
          <input type="hidden" name="matchdayId" value={target.id} />
          <label className="ad-field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><span>Mode pour J{target.number}</span>
            <select className="ad-select" name="mode" defaultValue={target.mercato_mode ?? ""}><option value="">Par défaut (Paramètres)</option><option value="auto">Automatique</option><option value="manual">Manuel</option></select>
          </label>
        </ActionForm>}
      </div>
      <div className="ad-card ad-card--steps" style={{ padding: 20, marginBottom: 20 }}>
        <PhaseStepper steps={steps} active={stageToStep[stage] ?? "thawed"} doneBefore={false} />
        <div className="ad-step-actions">{actions}</div>
      </div>
      <div className="ad-table-wrap">{body}</div>
    </main>
  );
}

type Db = ReturnType<typeof createSupabaseAdminClient>;
/** Per-player value table: preview while frozen (from the order book), recorded values once updated. */
async function valueRows(db: Db, matchdayId: string, stage: string): Promise<{ error: string } | { list: { id: string; name: string; club: string; before: number; purchases: number; sales: number; initial: number; delta: number; after: number; price: number }[] }> {
  const { data: orders } = await db.from("mercado_orders").select("id,squad_id,sold_player_id,bought_player_id,status").eq("matchday_id", matchdayId).in("status", ["pending", "executed"]);
  const ids = [...new Set((orders ?? []).flatMap((o) => [o.sold_player_id, o.bought_player_id]))];
  if (!ids.length) return { list: [] };
  const [{ data: players }, { data: members }, { data: executions }, { data: history }] = await Promise.all([
    db.from("players").select("id,first_name,last_name,marketfoot_value,clubs(name)").in("id", ids),
    db.from("squad_members").select("squad_id,player_id,is_initial").in("squad_id", [...new Set((orders ?? []).map((o) => o.squad_id))]),
    db.from("mercado_order_executions").select("order_id,before_member").in("order_id", (orders ?? []).map((o) => o.id)),
    db.from("player_value_history").select("player_id,previous_value,next_value,created_at").eq("matchday_id", matchdayId).eq("reason", "mercado_demand").order("created_at"),
  ]);
  await ensureRulesSettings(); // market.valueFloor and mercadoSharePct for the preview
  let preview: Awaited<ReturnType<typeof buildMercadoReview>>["values"] | null = null;
  if (stage === "frozen") { try { preview = (await buildMercadoReview(matchdayId)).values; } catch (error) { return { error: error instanceof Error ? error.message : "La revue est indisponible." }; } }
  const list = (players ?? []).map((p) => {
    const bought = (orders ?? []).filter((o) => o.bought_player_id === p.id).length;
    const soldOrders = (orders ?? []).filter((o) => o.sold_player_id === p.id);
    const initialSales = soldOrders.filter((o) => stage === "frozen" ? members?.some((m) => m.squad_id === o.squad_id && m.player_id === p.id && m.is_initial) : (executions?.find((e) => e.order_id === o.id)?.before_member as { is_initial?: boolean } | null | undefined)?.is_initial).length;
    const hist = (history ?? []).find((h) => h.player_id === p.id);
    const view = preview?.find((v) => v.playerId === p.id);
    const before = view ? view.beforeValue : hist ? Number(hist.previous_value) : Number(p.marketfoot_value);
    const after = hist ? Number(hist.next_value) : applyMercadoValueChange(before, view?.delta ?? 0);
    return { id: p.id, name: `${p.first_name?.[0] ?? ""}. ${(p as unknown as { last_name: string }).last_name}`.trim(), club: one(p.clubs)?.name ?? "", before, purchases: view?.purchases ?? bought, sales: view?.sales ?? soldOrders.length - initialSales, initial: initialSales, delta: after - before, after, price: view?.price ?? calculateMercadoPrice(before, after) };
  });
  return { list: list.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)) };
}
