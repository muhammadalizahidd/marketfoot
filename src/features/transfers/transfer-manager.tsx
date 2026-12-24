"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { Bench, DisplayModeSwitch, Pitch, PlayerCard, type DisplayMode, type PitchPlayer } from "@/components/team/pitch";
import { MarketPeriodPicker, useMarketPeriod, type ValueChange } from "@/components/team/market-period";
import { SheetBackdrop, TeamTabs } from "@/components/team/team-tabs";
import { HelpTip } from "@/components/team/help-tip";
import { clubShortName, initialSurname } from "@/lib/names";
import { PlayerPanel } from "@/components/team/player-panel";
import { submitDirectTransfer, submitMercadoTransfer, type TransferActionState } from "./actions";
import { OrderBook, type MercadoOrderView, type MercatoImpacts } from "./order-book";
import { clubCode } from "@/lib/club-codes";
import { getJerseyImage } from "@/lib/jersey-map";
import { checkTransferBudget, getTransferTaxRate, type TransferMode } from "@/rules/transfers";
import { formatParisMoment } from "@/lib/mercato-schedule";
import { marketfootRulesConfig } from "@/rules/config";
import { moneySum } from "@/rules/money";

export function getClubAbbreviation(clubName?: string): string {
  return clubName ? clubCode(clubName) : "L1";
}

// ponytail: compact french euro format matching Figma (e.g. 18,60 M€, 645 k€)
export function formatCompactEuro(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const val = amount / 1_000_000;
    return `${val.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
  }
  if (abs >= 1_000) {
    const val = amount / 1_000;
    return `${Math.round(val).toLocaleString("fr-FR")} k€`;
  }
  return `${amount.toLocaleString("fr-FR")} €`;
}

function Chevron() {
  return <span className="chev" aria-hidden="true"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></span>;
}

export type TransferMember = {
  id: string;
  name: string;
  position: string;
  value: number;
  isStarter: boolean;
  isCaptain: boolean;
  frozen?: boolean;
  clubName?: string;
  clubId?: string;
  acquiredValue?: number;
  valueHistory?: ValueChange[];
  owners?: number;
  starters?: number;
};

export type CataloguePlayer = {
  id: string;
  name: string;
  position: string;
  club: string;
  clubId?: string;
  value: number;
  owned: boolean;
  /** His club kicks off within 2 h or has already played this matchday: he cannot be bought for now. */
  frozen?: boolean;
};

export type { MercadoOrderView } from "./order-book";

/** Frozen-player hover (Figma "Hover player no transfert"). */
const FROZEN_HINT = "Ton joueur est gelé, tu ne peux pas le transférer durant cette période.";
const FROZEN_BUY_HINT = "Son match commence dans moins de 2 h ou a déjà été joué : ce joueur ne peut pas être acheté pour l’instant.";

/** PRD §26.1: player names outside selection rows open the full player profile. */
function PlayerLink({ id, name, className }: { id?: string; name: string; className?: string }) {
  if (!id) return <span className={className}>{name}</span>;
  return <Link href={`/joueurs?player=${id}`} className={className ? `${className} tm-name-link` : "tm-name-link"} title={`Voir le profil de ${name}`}>{name}</Link>;
}

const formation: Record<string, number> = { FW: 3, MF: 3, DF: 4, GK: 1 };
const positionOrder = ["FW", "MF", "DF", "GK"];
const positionLabel: Record<string, string> = { GK: "Gardien", DF: "Défenseur", MF: "Milieu", FW: "Attaquant" };
const pillClass = (set: boolean) => (set ? "filter-pill-btn is-set" : "filter-pill-btn");
const priceBands = [
  { key: "lt5", label: "Moins de 5 M€", min: 0, max: 5_000_000 },
  { key: "5-10", label: "5 à 10 M€", min: 5_000_000, max: 10_000_000 },
  { key: "10-15", label: "10 à 15 M€", min: 10_000_000, max: 15_000_000 },
  { key: "gt15", label: "Plus de 15 M€", min: 15_000_000, max: Infinity },
];

export function TransferManager({
  members = [],
  catalogue = [],
  mode,
  matchdayNumber = 1,
  matchdayId = null,
  currentBudget = 0,
  transfersAlreadyMade = 0,
  orders = [],
  taxRates,
  windowClosed = false,
  windowClosesAt = null,
  nextWindowOpensAt = null,
  mercatoStage = null,
  impacts = { buy: 20_000, sale: 20_000, pricePct: 50 },
  commission = 0,
  initialView = null,
  lastMercatoAt = null,
}: {
  members: TransferMember[];
  catalogue: CataloguePlayer[];
  mode: TransferMode | null;
  matchdayNumber?: number;
  matchdayId?: string | null;
  currentBudget: number;
  transfersAlreadyMade?: number;
  orders?: MercadoOrderView[];
  /** Rates resolved on the server from the active Barèmes. */
  taxRates?: { direct: number; mercado: number };
  /** Mercato closed (stage frozen / updated): orders are executing, nothing can be added or cancelled. */
  windowClosed?: boolean;
  /** Closing time of the open Mercato (Figma "Team Page - Transfer MERCATO"). */
  windowClosesAt?: string | null;
  /** Planned opening of the next Mercato, shown while no transfer is possible. */
  nextWindowOpensAt?: string | null;
  /** Mercato stage of the matchday in its Mercato (open / frozen / updated), null outside the Mercato. */
  mercatoStage?: string | null;
  /** Mercato value and price rules from the Barèmes (help text of the order book). */
  impacts?: MercatoImpacts;
  /** Fixed commission per Mercato order, from the Barèmes (the database adds it to every order). */
  commission?: number;
  /** Tab asked for in the URL (?vue=carnet|ordre). */
  initialView?: "carnet" | "ordre" | null;
  /** End of the last executed Mercato (ISO), the default start of the "Marché" view. */
  lastMercatoAt?: string | null;
}) {
  const [soldPlayerId, setSoldPlayerId] = useState<string>("");
  const [boughtPlayerId, setBoughtPlayerId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [positionFilter, setPositionFilter] = useState<string>("ALL");
  const [inBudgetOnly, setInBudgetOnly] = useState(false);
  const [priceFilter, setPriceFilter] = useState<string>("ALL");
  const [clubFilter, setClubFilter] = useState<string>("ALL");
  const [selectedPlayerForModal, setSelectedPlayerForModal] = useState<CataloguePlayer | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("value");
  const market = useMarketPeriod(lastMercatoAt);

  // During the Mercato the panel has two tabs (docs/MERCATO_ORDER_BOOK_PLAN.md): the order book and the new-order form.
  const inMercato = mode === "mercado";
  const [view, setView] = useState<"carnet" | "ordre">(initialView ?? (orders.length > 0 ? "carnet" : "ordre"));
  const showView = (next: "carnet" | "ordre") => {
    setView(next);
    const url = new URL(window.location.href); url.searchParams.set("vue", next);
    window.history.replaceState(window.history.state, "", url);
  };
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const showBook = inMercato && view === "carnet";

  // Server actions. A Mercato order that goes through sends the gamer back to the book, with the form reset.
  const transferAction = async (previous: TransferActionState, formData: FormData) => {
    if (!inMercato) return submitDirectTransfer(previous, formData);
    const result = await submitMercadoTransfer(previous, formData);
    if (result.success) {
      setSoldPlayerId(""); setBoughtPlayerId("");
      setHighlightId(result.orderId ?? null);
      showView("carnet");
    }
    return result;
  };
  const [state, action, pending] = useActionState(transferAction, {} as TransferActionState);

  const soldPlayer = members.find((m) => m.id === soldPlayerId);
  const boughtPlayer = catalogue.find((p) => p.id === boughtPlayerId);
  const requiredPosition = soldPlayer?.position ?? null;

  // Tax calculation per rules
  const taxRate = useMemo(() => {
    try {
      if (taxRates) return mode === "mercado" ? taxRates.mercado : taxRates.direct;
      return getTransferTaxRate(matchdayNumber, mode === "mercado" ? "mercado" : "direct");
    } catch {
      return 0.07;
    }
  }, [matchdayNumber, mode, taxRates]);

  const taxPercentDisplay = Math.round(taxRate * 100);
  const soldValue = soldPlayer ? soldPlayer.value : 0;
  const boughtValue = boughtPlayer ? boughtPlayer.value : 0;
  // Same budget rule as the database: in the Mercato it also counts the commission and the pending orders.
  const budgetMode: TransferMode = mode === "mercado" ? "mercado" : "direct";
  const pendingOrders = useMemo(() => orders.filter((o) => o.status === "pending"), [orders]);
  const pendingOrdersNet = useMemo(() => moneySum(...pendingOrders.map((o) => o.estimatedCost)), [pendingOrders]);
  const budgetCheck = (bought: number) => checkTransferBudget({ mode: budgetMode, budget: currentBudget, pendingOrdersNet, soldValue, boughtValue: bought, taxRate, commission });
  const selectedCheck = checkTransferBudget({ mode: budgetMode, budget: currentBudget, pendingOrdersNet, soldValue, boughtValue, taxRate, commission });
  const taxAmount = boughtPlayer ? selectedCheck.tax : 0;
  const orderCommission = budgetMode === "mercado" && boughtPlayer ? commission : 0;
  const netTransferTotal = soldValue - boughtValue - taxAmount - orderCommission;
  const budgetAfterTransfer = selectedCheck.resultingBudget;

  // Club limits validation (max 4 per club)
  // Counted on the team after every pending order, like the database.
  const clubCountWith = useMemo(() => {
    const leaving = new Set([soldPlayerId, ...pendingOrders.map((o) => o.soldId)]);
    const arriving = new Set(pendingOrders.map((o) => o.boughtId));
    const kept = [...members.filter((m) => !leaving.has(m.id)), ...catalogue.filter((p) => arriving.has(p.id))];
    return (clubId: string | undefined) => kept.filter((p) => p.clubId === clubId).length + 1;
  }, [members, catalogue, pendingOrders, soldPlayerId]);
  const clubCountAfter = boughtPlayer?.clubId ? clubCountWith(boughtPlayer.clubId) : 0;

  const isClubLimitExceeded = clubCountAfter > marketfootRulesConfig.squad.maxPlayersPerClub;
  const isBudgetSufficient = selectedCheck.ok;
  const quotaLimit = marketfootRulesConfig.transfers.quotaPerMatchday; // 4
  const isQuotaReached = transfersAlreadyMade >= quotaLimit;
  const quotaReachedText = `Tu as utilisé tes ${quotaLimit} transferts pour cette journée. Tu pourras de nouveau transférer après la prochaine journée.`;

  const mercatoText = mode !== "mercado" ? null
    : mercatoStage === "updated" ? "Le mercato est terminé : tes ordres ont été exécutés. Les transferts directs ouvrent bientôt."
    : windowClosed ? "Le mercato est fermé : les ordres sont en cours d’exécution. Les transferts directs rouvrent ensuite."
    : windowClosesAt ? `Le mercato ferme ${formatParisMoment(windowClosesAt)}. Ajoute tes ordres de transfert avant cette heure (4 maximum entre deux journées, transferts directs compris).`
    : "La période de mercato est ouverte : ajoute tes ordres de transfert avant la fermeture (4 maximum).";
  const closedText = nextWindowOpensAt ? `Aucun transfert possible pour le moment. Prochain mercato : ${formatParisMoment(nextWindowOpensAt)}.` : "Aucune période de transfert n’est actuellement ouverte.";

  const canSubmit = Boolean(
    mode &&
    !windowClosed &&
    soldPlayerId &&
    boughtPlayerId &&
    soldPlayerId !== boughtPlayerId &&
    !isQuotaReached &&
    !isClubLimitExceeded &&
    !boughtPlayer?.frozen &&
    !soldPlayer?.frozen &&
    (!requiredPosition || boughtPlayer?.position === requiredPosition) &&
    isBudgetSufficient &&
    !pending
  );

  // Filtered catalogue
  const filteredCatalogue = useMemo(() => {
    let list = catalogue.filter((p) => !p.owned);
    const activePosition = requiredPosition ?? positionFilter;
    if (activePosition !== "ALL") {
      list = list.filter((p) => p.position === activePosition);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || p.club.toLowerCase().includes(q));
    }
    const band = priceBands.find((item) => item.key === priceFilter);
    if (band) list = list.filter((p) => p.value >= band.min && p.value < band.max);
    if (clubFilter !== "ALL") list = list.filter((p) => p.club === clubFilter);
    if (inBudgetOnly) {
      // Only players that can really be bought now: affordable after tax (and commission + pending orders in the
      // Mercato), not frozen, and not a fifth player from one club.
      const maxPerClub = marketfootRulesConfig.squad.maxPlayersPerClub;
      list = list.filter((p) => !p.frozen && budgetCheck(p.value).ok && clubCountWith(p.clubId) <= maxPerClub);
    }
    // Frozen players stay visible (greyed) but after the ones that can be bought now.
    return [...list.filter((p) => !p.frozen), ...list.filter((p) => p.frozen)];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- budgetCheck is rebuilt from the listed inputs every render.
  }, [catalogue, positionFilter, priceFilter, clubFilter, requiredPosition, searchQuery, inBudgetOnly, currentBudget, soldValue, taxRate, clubCountWith, pendingOrdersNet, commission, budgetMode]);
  const clubs = useMemo(() => [...new Set(catalogue.map((p) => p.club).filter(Boolean))].sort((a, b) => clubShortName(a).localeCompare(clubShortName(b), "fr")), [catalogue]);

  // Click on pitch / bench slot sets sold player
  const handleSlotClick = (member?: TransferMember) => {
    if (!member) return;
    if (member.frozen) return;
    if (soldPlayerId === member.id) {
      setSoldPlayerId("");
    } else {
      setSoldPlayerId(member.id);
      setPositionFilter(member.position);
      setBoughtPlayerId((current) => catalogue.find((player) => player.id === current)?.position === member.position ? current : "");
    }
  };

  const [starters] = useState(() =>
    new Set(
      members.some((m) => m.isStarter)
        ? members.filter((m) => m.isStarter).map((m) => m.id)
        : Object.entries(formation).flatMap(([position, count]) =>
            members.filter((m) => m.position === position).slice(0, count).map((m) => m.id)
          )
    )
  );

  const renderSlot = (member: TransferMember | undefined, position: string, key: string) => {
    if (!member) return <PlayerCard key={key} position={position} mode={displayMode} disabled />;
    const isSelected = soldPlayerId === member.id;
        const acquired = member.acquiredValue ?? member.value;
    const shown: PitchPlayer = {
          id: member.id,
          clubId: member.clubId,
          name: member.name,
          clubName: member.clubName,
          value: member.value,
          changePct: acquired > 0 ? ((member.value - acquired) / acquired) * 100 : 0,
          acquiredValue: acquired,
          speculation: market.marketChange(member),
          owners: member.owners,
          starters: member.starters,
          isCaptain: member.isCaptain,
          frozen: member.frozen,
        };
    return <PlayerCard key={key} player={shown} position={position} mode={displayMode} state={{ selected: isSelected }} disabled={member.frozen} frozenHint={FROZEN_HINT} onSelect={() => handleSlotClick(member)} onOpenPlayer={() => setSelectedPlayerForModal({ id: member.id, name: member.name, position: member.position, club: member.clubName ?? "", clubId: member.clubId, value: member.value, owned: true })} />;
  };

  const pitchRows = positionOrder.map((position) => {
    const posMembers = members.filter((m) => m.position === position && starters.has(m.id));
    return Array.from({ length: formation[position] }).map((_, i) => renderSlot(posMembers[i], position, `${position}-${i}`));
  });
  const benchRows = positionOrder.map((position) => {
    const posMembers = members.filter((m) => m.position === position && !starters.has(m.id));
    return Array.from({ length: 2 }).map((_, i) => renderSlot(posMembers[i], position, `b-${position}-${i}`));
  });

  return (
    <div className={`tm-workspace tm-workspace--transfert tm-workspace--sheet${selectedPlayerForModal ? " tm-workspace--with-player" : ""}`}>
      <div className="tm-main">
        <TeamTabs active="transfert" />
        <div className="tm-switchbar">
          <DisplayModeSwitch mode={displayMode} onChange={setDisplayMode} />
          {displayMode === "speculation" && <MarketPeriodPicker state={market} />}
        </div>
        <div className="tm-field">
          <Pitch rows={pitchRows} />
          <Bench rows={benchRows} />
        </div>

        {!mode && <div className="tm-alert tm-alert--info">{closedText}</div>}
        {state.error && <div className="tm-alert tm-alert--error">{state.error}</div>}
        {state.success && <div className="tm-alert tm-alert--success">{state.success}</div>}
      </div>

      <SheetBackdrop />
      <div className="tm-aside">
      {selectedPlayerForModal && (
        <PlayerPanel
          player={{ id: selectedPlayerForModal.id, name: selectedPlayerForModal.name, clubName: selectedPlayerForModal.club, clubId: selectedPlayerForModal.clubId, position: selectedPlayerForModal.position, value: selectedPlayerForModal.value }}
          onClose={() => setSelectedPlayerForModal(null)}
        />
      )}
      <aside className="tm-panel tm-panel--form" aria-label={showBook ? "Carnet de transferts" : "Transferts"}>
        <header className="tm-panel-head">
          <h2>
            {showBook ? "Carnet de transferts" : "Transferts"}
            <HelpTip text={showBook ? "Tes ordres de ce mercato. Ils sont exécutés à la fermeture et peuvent être supprimés tant que le mercato est ouvert : chaque suppression libère un transfert." : mercatoText ?? "Choisis le joueur à remplacer puis sélectionne un joueur au même poste. Tu as droit à 4 transferts entre chaque journée, mercato compris."} />
          </h2>
          <HelpTip className="tm-help--end" text={isQuotaReached ? quotaReachedText : `${transfersAlreadyMade} transfert${transfersAlreadyMade > 1 ? "s" : ""} sur ${quotaLimit} utilisé${transfersAlreadyMade > 1 ? "s" : ""} pour cette journée, mercato compris.`}>
            {/* Figma "Team Page - Transfert MERCATO": MERCATO badge during the window; the 4 segments still show the quota. */}
            <span className="tm-badge">{inMercato ? "MERCATO" : `${transfersAlreadyMade}/${quotaLimit}`}</span>
          </HelpTip>
        </header>
        <div className="tm-panel-quota" aria-hidden="true">
          {Array.from({ length: quotaLimit }).map((_, i) => (
            <div key={i} className={`transfer-segment ${i < transfersAlreadyMade ? "is-active" : ""}`} />
          ))}
        </div>
        {inMercato && (
          <div className="tm-order-tabs" role="tablist" aria-label="Mercato"
            onKeyDown={(event) => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); const next = view === "carnet" ? "ordre" : "carnet"; showView(next); (event.currentTarget.querySelector(`[data-view="${next}"]`) as HTMLButtonElement | null)?.focus(); } }}>
            <button type="button" role="tab" data-view="carnet" aria-selected={view === "carnet"} tabIndex={view === "carnet" ? 0 : -1} className={`tm-order-tab${view === "carnet" ? " is-active" : ""}`} onClick={() => showView("carnet")}>
              Carnet <span className="tm-order-count">{orders.filter((o) => o.status === "pending" || o.outcome === "executed").length}</span>
            </button>
            <button type="button" role="tab" data-view="ordre" aria-selected={view === "ordre"} tabIndex={view === "ordre" ? 0 : -1} className={`tm-order-tab${view === "ordre" ? " is-active" : ""}`} onClick={() => showView("ordre")}>
              Nouvel ordre
            </button>
          </div>
        )}
        {/* Figma "Transferts": grey budget strip under the blue header (the order book shows its own estimated budget). */}
        {!showBook && <div className="tm-panel-budget">Budget : {formatCompactEuro(currentBudget)}</div>}
        {/* Mobile only (hidden on desktop): the closed-window notice sits inside the sheet instead of over the header. */}
        {!mode && <div className="tm-alert tm-alert--info tm-panel-note">{closedText}</div>}
        {/* Figma "Team Page - Transfer MERCATO": the closing date and time, inside the panel (never over the pitch). */}
        {mercatoText && <div className="tm-alert tm-alert--info tm-mercato-note" role="status">{mercatoText}</div>}
        {/* PRD §26.1: transfer-limit message once the 4-transfer quota is spent. */}
        {mode && isQuotaReached && <div className="tm-alert tm-alert--info tm-quota-note" role="status">{quotaReachedText}</div>}

        {showBook ? (
          <OrderBook
            orders={orders}
            budget={currentBudget}
            editable={!windowClosed && mercatoStage === "open"}
            addDisabledReason={windowClosed ? "Le mercato est fermé." : isQuotaReached ? `Tu as utilisé tes ${quotaLimit} transferts pour cette journée.` : null}
            impacts={impacts}
            highlightId={highlightId}
            format={formatCompactEuro}
            onAdd={() => showView("ordre")}
          />
        ) : (<>
        {/* Scrollable Form Body */}
        <div className="transfer-drawer-body">
          {/* Card 1: Le joueur que tu vends */}
          <div className="transfer-step-card">
            <div className="step-card-header">
              <span className="step-circle">1</span>
              <span className="step-title">Le joueur que tu vends</span>
            </div>
            {soldPlayer ? (
              <div className="transfer-dashed-slot has-player">
                <div className="dashed-slot-left">
                  <img
                    src={getJerseyImage(soldPlayer.clubName)}
                    alt=""
                    className="transfer-slot-jersey"
                  />
                  <PlayerLink id={soldPlayer.id} name={initialSurname(soldPlayer.name)} className="transfer-slot-name" />
                </div>
                <div className="dashed-slot-right">
                  <span className="transfer-slot-price">{formatCompactEuro(soldPlayer.value)}</span>
                  <button
                    type="button"
                    className="transfer-slot-clear"
                    onClick={() => setSoldPlayerId("")}
                    title="Désélectionner"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ) : (
              <div className="transfer-dashed-slot is-empty">
                <span>Choisis ton joueur à vendre</span>
              </div>
            )}
          </div>

          {/* Card 2: Le joueur que tu achètes */}
          <div className="transfer-step-card">
            <div className="step-card-header">
              <span className="step-circle">2</span>
              <span className="step-title">Le joueur que tu achètes</span>
            </div>

            {/* Selected bought player preview */}
            {boughtPlayer ? (
              <div className="transfer-dashed-slot has-player">
                <div className="dashed-slot-left">
                  <img
                    src={getJerseyImage(boughtPlayer.club)}
                    alt=""
                    className="transfer-slot-jersey"
                  />
                  <PlayerLink id={boughtPlayer.id} name={initialSurname(boughtPlayer.name)} className="transfer-slot-name" />
                </div>
                <div className="dashed-slot-right">
                  <span className="transfer-slot-price">{formatCompactEuro(boughtPlayer.value)}</span>
                  <button
                    type="button"
                    className="transfer-slot-clear"
                    onClick={() => setBoughtPlayerId("")}
                    title="Désélectionner"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ) : (
              <div className="transfer-dashed-slot is-empty">
                <span>Choisis ton joueur à acheter</span>
              </div>
            )}

            {/* Search input */}
            <div className="transfer-search-box">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="text"
                placeholder="Rechercher un joueur..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Filters: Poste, Prix, Club (real dropdowns, client 29 Nov) */}
            <div className="transfer-filters-row">
              <label className={pillClass((requiredPosition ?? positionFilter) !== "ALL")}>
                <select aria-label="Poste" value={requiredPosition ?? positionFilter} disabled={Boolean(requiredPosition)} onChange={(e) => setPositionFilter(e.target.value)}>
                  <option value="ALL">Poste</option>
                  {positionOrder.slice().reverse().map((code) => <option key={code} value={code}>{positionLabel[code]}</option>)}
                </select>
                <Chevron />
              </label>
              <label className={pillClass(priceFilter !== "ALL")}>
                <select aria-label="Prix" value={priceFilter} onChange={(e) => setPriceFilter(e.target.value)}>
                  <option value="ALL">Prix</option>
                  {priceBands.map((band) => <option key={band.key} value={band.key}>{band.label}</option>)}
                </select>
                <Chevron />
              </label>
              <label className={pillClass(clubFilter !== "ALL")}>
                <select aria-label="Club" value={clubFilter} onChange={(e) => setClubFilter(e.target.value)}>
                  <option value="ALL">Club</option>
                  {clubs.map((club) => <option key={club} value={club}>{clubShortName(club)}</option>)}
                </select>
                <Chevron />
              </label>
            </div>

            {/* Checkbox: Dans mon budget */}
            <div className="budget-checkbox-row">
              <label className={`budget-toggle-pill ${inBudgetOnly ? "is-active" : ""}`}>
                <input
                  type="checkbox"
                  checked={inBudgetOnly}
                  onChange={(e) => setInBudgetOnly(e.target.checked)}
                />
                <span className="budget-check-icon">✓</span>
                <span>Dans mon budget</span>
              </label>
            </div>

            <p className="transfer-catalogue-count" aria-live="polite">{filteredCatalogue.length} joueur{filteredCatalogue.length > 1 ? "s" : ""}</p>
            {/* Catalogue list */}
            <div className="transfer-catalogue-list">
              {filteredCatalogue.map((player) => {
                const isSelected = player.id === boughtPlayerId;
                return (
                  <div
                    key={player.id}
                    className={`catalogue-player-row ${isSelected ? "is-selected" : ""}${player.frozen ? " is-frozen" : ""}`}
                    onClick={() => { if (!player.frozen) setBoughtPlayerId(player.id); }}
                    aria-disabled={player.frozen || undefined}
                    title={player.frozen ? FROZEN_BUY_HINT : undefined}
                  >
                    <img src={getJerseyImage(player.club)} alt="" className="catalogue-row-jersey" />
                    <span className="catalogue-club-badge">{getClubAbbreviation(player.club)}</span>
                    <span className="catalogue-player-name">{initialSurname(player.name)}</span>
                    <span className="catalogue-player-price">{formatCompactEuro(player.value)}</span>
                    <button
                      type="button"
                      className="catalogue-eye-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlayerForModal((current) => (current?.id === player.id ? null : player));
                      }}
                      title="Détails du joueur"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>
                  </div>
                );
              })}
              {filteredCatalogue.length === 0 && (
                <div className="catalogue-empty">Aucun joueur correspondant trouvé.</div>
              )}
            </div>
          </div>

          {/* Card 3: Coût du transfert */}
          <div className="transfer-step-card">
            <div className="step-card-header">
              <span className="step-circle">3</span>
              <span className="step-title">Coût du transfert</span>
            </div>

            <div className="cost-breakdown-table">
              <div className="cost-row">
                <span className="cost-label">Prix de vente :</span>
                <span className={`cost-val ${soldPlayer ? "val-positive" : "val-muted"}`}>
                  {soldPlayer ? `+ ${formatCompactEuro(soldValue)}` : "—"}
                </span>
              </div>
              <div className="cost-row">
                <span className="cost-label">Prix d’achat :</span>
                <span className={`cost-val ${boughtPlayer ? "val-negative" : "val-muted"}`}>
                  {boughtPlayer ? `- ${formatCompactEuro(boughtValue)}` : "—"}
                </span>
              </div>
              <div className="cost-row">
                <span className="cost-label">Taxe ({taxPercentDisplay}%) :</span>
                <span className={`cost-val ${boughtPlayer ? "val-negative" : "val-muted"}`}>
                  {boughtPlayer ? `- ${formatCompactEuro(taxAmount)}` : "—"}
                </span>
              </div>
              {budgetMode === "mercado" && commission > 0 && (
                <div className="cost-row">
                  <span className="cost-label">Commission :</span>
                  <span className={`cost-val ${boughtPlayer ? "val-negative" : "val-muted"}`}>
                    {boughtPlayer ? `- ${formatCompactEuro(commission)}` : "—"}
                  </span>
                </div>
              )}
              <hr className="cost-divider" />
              <div className="cost-row cost-total-row">
                <span className="cost-label">Total :</span>
                <span
                  className={`cost-val ${
                    netTransferTotal > 0
                      ? "val-positive"
                      : netTransferTotal < 0
                      ? "val-negative"
                      : "val-muted"
                  }`}
                >
                  {soldPlayer || boughtPlayer
                    ? `${netTransferTotal >= 0 ? "+ " : ""}${formatCompactEuro(netTransferTotal)}`
                    : "—"}
                </span>
              </div>
            </div>
          </div>

        </div>

        {/* Footer: Mint Budget Card + Valider Button */}
        <div className="transfer-drawer-footer">
          <div className="transfer-budget-mint-card">
            <span className="mint-card-label">Budget après transfert :</span>
            {/* Figma "Transferts": the label stands alone until a player is chosen. */}
            {(soldPlayer || boughtPlayer) && (
              <span
                className={`mint-card-value ${budgetAfterTransfer >= 0 ? "val-positive" : "val-negative"}`}
              >
                {budgetAfterTransfer >= 0 ? "+ " : ""}
                {formatCompactEuro(budgetAfterTransfer)}
              </span>
            )}
          </div>

          <form action={action} className="transfer-form-submit">
            <input type="hidden" name="soldPlayerId" value={soldPlayerId} />
            <input type="hidden" name="boughtPlayerId" value={boughtPlayerId} />
            <button
              type="submit"
              disabled={!canSubmit}
              className={`transfer-valider-btn ${canSubmit ? "is-enabled" : ""}`}
            >
              {pending
                ? "Validation..."
                : windowClosed
                ? "Mercato fermé"
                : isQuotaReached
                ? "Quota atteint (4/4)"
                : soldPlayer?.frozen || boughtPlayer?.frozen
                ? "Joueur gelé (match dans moins de 2 h)"
                : isClubLimitExceeded
                ? "Max 4 joueurs par club"
                : !isBudgetSufficient
                ? currentBudget < 0 ? "Ton budget négatif doit remonter" : "Budget insuffisant"
                : mode === "mercado"
                ? "Ajouter un ordre Mercato"
                : "Valider"}
            </button>
          </form>
        </div>
        </>)}
      </aside>
      </div>

    </div>
  );
}
