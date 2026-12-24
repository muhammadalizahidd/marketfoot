"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { HelpTip } from "@/components/team/help-tip";
import { getJerseyImage } from "@/lib/jersey-map";
import { initialSurname } from "@/lib/names";
import { estimateMercatoBudget } from "@/rules/transfers";
import { cancelMercadoTransfer, type TransferActionState } from "./actions";

/** One Mercato order as the order book shows it (docs/MERCATO_ORDER_BOOK_PLAN.md). Values are the ones at submission, then the prices paid. */
export type MercadoOrderView = {
  id: string;
  status: string;
  sold: string;
  bought: string;
  soldId?: string;
  boughtId?: string;
  position: string;
  soldClub: string;
  boughtClub: string;
  soldValue: number;
  boughtValue: number;
  tax: number;
  commission: number;
  estimatedCost: number;
  /** After execution: what happened and the budget change actually applied. */
  outcome?: "executed" | "rejected";
  finalDelta?: number;
};

/** Value move per purchase / sale, and the share of a player's change that goes into the Mercato price (Barèmes). */
export type MercatoImpacts = { buy: number; sale: number; pricePct: number };

const positionLabel: Record<string, string> = { GK: "Gardien", DF: "Défenseur", MF: "Milieu", FW: "Attaquant" };

type Format = (amount: number) => string;
const signed = (format: Format, amount: number) => `${amount > 0 ? "+ " : amount < 0 ? "− " : ""}${format(Math.abs(amount))}`;

function Arrow({ direction }: { direction: "out" | "in" }) {
  return (
    <span className={`tm-order-arrow tm-order-arrow--${direction}`} aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {direction === "out" ? <path d="M12 5v14M5 12l7 7 7-7" /> : <path d="M12 19V5M5 12l7-7 7 7" />}
      </svg>
    </span>
  );
}

function Bin() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9 3h6l1 2h4v2H4V5h4l1-2Z" /><path d="M6 9h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 9Z" />
    </svg>
  );
}

function PlayerName({ id, name, strong }: { id?: string; name: string; strong?: boolean }) {
  const label = initialSurname(name);
  const className = `tm-order-name${strong ? " is-strong" : ""}`;
  return id ? <Link href={`/joueurs?player=${id}`} className={`${className} tm-name-link`} title={`Voir le profil de ${name}`}>{label}</Link> : <span className={className}>{label}</span>;
}

function OrderCard({ order, editable, highlighted, format }: { order: MercadoOrderView; editable: boolean; highlighted: boolean; format: Format }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(cancelMercadoTransfer, {} as TransferActionState);
  if (state.success) return null;
  const amount = order.finalDelta ?? order.estimatedCost;
  const breakdown = `Vente ${signed(format, order.soldValue)} · Achat ${signed(format, -order.boughtValue)} · Taxe ${signed(format, -order.tax)}${order.commission ? ` · Commission ${signed(format, -order.commission)}` : ""}`;
  return (
    <li className={`tm-order-card${highlighted ? " is-new" : ""}${pending ? " is-pending" : ""}`}>
      <div className="tm-order-top">
        <span className={`tm-order-tag tm-order-tag--${order.position}`}>{positionLabel[order.position] ?? order.position}</span>
        {order.outcome === "executed" && <span className="tm-order-status tm-order-status--done">Exécuté</span>}
        {order.outcome === "rejected" && <span className="tm-order-status tm-order-status--rejected">Rejeté</span>}
        {editable && order.status === "pending" && !confirming && (
          <HelpTip className="tm-help--end" text="Supprimer">
            <button type="button" className="tm-order-bin" onClick={() => setConfirming(true)} aria-label={`Supprimer l’ordre ${order.sold} → ${order.bought}`} disabled={pending}>
              <Bin />
            </button>
          </HelpTip>
        )}
      </div>
      <div className="tm-order-row">
        <Arrow direction="out" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getJerseyImage(order.soldClub)} alt="" className="tm-order-jersey" />
        <PlayerName id={order.soldId} name={order.sold} />
        <span className="tm-order-value">{format(order.soldValue)}</span>
      </div>
      <div className="tm-order-row">
        <Arrow direction="in" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getJerseyImage(order.boughtClub)} alt="" className="tm-order-jersey" />
        <PlayerName id={order.boughtId} name={order.bought} strong />
        <span className="tm-order-value is-strong">{format(order.boughtValue)}</span>
      </div>
      <div className="tm-order-cost">
        <span>{order.finalDelta !== undefined ? "Coût final" : "Coût estimé"}</span>
        <HelpTip className="tm-help--end" text={breakdown}>
          <b className={amount < 0 ? "val-negative" : "val-positive"}>{signed(format, amount)}</b>
        </HelpTip>
      </div>
      {confirming && (
        <form action={action} className="tm-order-confirm" onKeyDown={(event) => { if (event.key === "Escape") setConfirming(false); }}>
          <input type="hidden" name="orderId" value={order.id} />
          <span>Supprimer cet ordre ? Il libère un transfert.</span>
          <div className="tm-order-confirm-actions">
            <button type="button" className="tm-order-keep" onClick={() => setConfirming(false)} disabled={pending}>Garder</button>
            <button type="submit" className="tm-order-delete" disabled={pending} autoFocus>{pending ? "Suppression…" : "Supprimer"}</button>
          </div>
        </form>
      )}
      {state.error && <p className="tm-order-error" role="alert">{state.error}</p>}
    </li>
  );
}

/** "Carnet de transferts" (Figma "Team Page - Transfert MERCATO"): the gamer's orders of this Mercato, deletable while it is open. */
export function OrderBook({ orders, budget, editable, addDisabledReason, impacts, highlightId, format, onAdd }: {
  orders: MercadoOrderView[];
  budget: number;
  /** Window open: orders can still be deleted. */
  editable: boolean;
  /** Why no order can be added (quota spent, window closed), shown under the button. */
  addDisabledReason?: string | null;
  impacts: MercatoImpacts;
  highlightId?: string | null;
  format: Format;
  onAdd: () => void;
}) {
  const pending = orders.filter((order) => order.status === "pending");
  const estimated = estimateMercatoBudget(budget, pending);
  return (
    <>
      <div className="transfer-drawer-body tm-order-body">
        {orders.length === 0 ? (
          <div className="tm-order-empty">Aucun ordre pour ce mercato.</div>
        ) : (
          <ul className="tm-order-list" aria-label="Ordres du mercato">
            {orders.map((order) => <OrderCard key={order.id} order={order} editable={editable} highlighted={order.id === highlightId} format={format} />)}
          </ul>
        )}
      </div>
      <div className="transfer-drawer-footer tm-order-footer">
        <p className="tm-order-help">
          Les prix sont fixés en fin de mercato. Chaque achat augmente la valeur du joueur de {format(impacts.buy)} et chaque vente la diminue de {format(impacts.sale)} (sauf composition initiale). Tu achètes et tu vends à la valeur d’avant le mercato, plus ou moins {impacts.pricePct} % de cette variation.
        </p>
        <div className="transfer-budget-mint-card">
          <span className="mint-card-label">Budget estimé après transfert :</span>
          <span className={`mint-card-value ${estimated >= 0 ? "val-positive" : "val-negative"}`}>{signed(format, estimated)}</span>
        </div>
        <button type="button" className={`transfer-valider-btn${addDisabledReason ? "" : " is-enabled"}`} disabled={Boolean(addDisabledReason)} onClick={onAdd}>
          Ajouter un transfert
        </button>
        {addDisabledReason && <p className="tm-order-reason">{addDisabledReason}</p>}
      </div>
    </>
  );
}
