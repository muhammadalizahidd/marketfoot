"use client";
import type { ReactNode, KeyboardEvent, MouseEvent } from "react";
import { useRouter } from "next/navigation";

import { getJerseyImage } from "@/lib/jersey-map";

/** Internal ids stay "speculation"/"owners"; the labels shown are "Marché" and "Effectif" (number of squads owning the player). "primes" is the history view. */
export type DisplayMode = "value" | "speculation" | "owners" | "primes";

export type PitchPlayer = {
  id: string;
  name: string;
  clubName?: string;
  clubId?: string;
  value: number;
  /** Percentage change since the gamer bought the player. */
  changePct?: number;
  /** Price the gamer paid, for the tooltip of the percentage. */
  acquiredValue?: number;
  /** Amount gained or lost (euros) over the market period. */
  speculation?: number;
  /** Number of squads holding the player (undefined while still hidden, before the end of the first Mercato). */
  owners?: number;
  /** Of those squads, how many start him in their line-up. */
  starters?: number;
  /** Primes earned for the gamer on a past matchday (history pitch). */
  primes?: number;
  isCaptain?: boolean;
  frozen?: boolean;
  /** Bought on that matchday (history pitch): shown with the replacement badge. */
  isIncoming?: boolean;
};

const mEuro = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
const kEuro = (value: number) => `${value < 0 ? "-" : ""}${Math.abs(Math.round(value / 1000)).toLocaleString("fr-FR")} k€`;

/**
 * Change since purchase, without its sign. One decimal under 10 % so a ±20 k€ market move on a 6 M€ player
 * reads 0,3 % instead of 0 % (client, 15 Dec); "0" only when the value has not moved at all.
 */
export function formatChangePct(pct: number): string {
  const abs = Math.abs(pct);
  if (abs === 0) return "0";
  if (abs >= 9.95) return Math.round(abs).toLocaleString("fr-FR");
  if (abs < 0.05) return "<0,1";
  return abs.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function Arrow({ up }: { up: boolean }) {
  return <svg width="9" height="7" viewBox="0 0 9 7" aria-hidden="true"><path d={up ? "M4.5 0 9 7H0z" : "M4.5 7 0 0h9z"} fill="currentColor" /></svg>;
}

/**
 * PRD §26.1 "meaning of the +/− indicator": mouse-hover bubble on the card pill.
 * Hover-only on purpose: the pill sits inside the card <button>, which must not contain
 * another tab stop (HTML content model), and the bubble is hidden on touch layouts anyway.
 */
function PillTip({ text, children, off }: { text: string; children: ReactNode; off?: boolean }) {
  if (off) return <>{children}</>;
  return (
    <span className="tm-help tm-help--pill">
      {children}
      <span className="tm-help-pop" aria-hidden="true">{text}</span>
    </span>
  );
}

/** `noTip`: the card already shows the frozen-player bubble, so the pill bubble would stack on it. */
function Metric({ player, mode, noTip }: { player: PitchPlayer; mode: DisplayMode; noTip?: boolean }) {
  if (mode === "owners") {
    if (player.owners === undefined) return <PillTip off={noTip} text="Visible après la fin du premier Mercato."><span className="tm-pill tm-pill--owners">—</span></PillTip>;
    return <PillTip off={noTip} text={`Dans ${player.owners} effectif${player.owners > 1 ? "s" : ""}.`}><span className="tm-pill tm-pill--owners">{player.owners}</span></PillTip>;
  }
  if (mode === "primes") {
    const amount = player.primes ?? 0;
    return <span className={`tm-pill ${amount < 0 ? "is-down" : amount > 0 ? "is-up" : "is-flat"}`}>{amount > 0 ? "+" : ""}{kEuro(amount)}</span>;
  }
  if (mode === "speculation") {
    const amount = player.speculation ?? 0;
    const text = amount > 0 ? `+ : plus-value de ${kEuro(amount)} sur la période.` : amount < 0 ? `− : moins-value de ${kEuro(-amount)} sur la période.` : "Valeur stable sur la période.";
    return <PillTip off={noTip} text={text}><span className={`tm-pill ${amount < 0 ? "is-down" : amount > 0 ? "is-up" : "is-flat"}`}>{kEuro(amount)}</span></PillTip>;
  }
  const pct = player.changePct ?? 0;
  const shown = formatChangePct(pct);
  const bought = player.acquiredValue;
  const detail = bought !== undefined ? ` Achat ${kEuro(bought)}, valeur ${kEuro(player.value)} (${player.value - bought > 0 ? "+" : ""}${kEuro(player.value - bought)}).` : "";
  const text = (pct > 0 ? `+${shown} % : valeur en hausse depuis ton achat.` : pct < 0 ? `−${shown} % : valeur en baisse depuis ton achat.` : "Valeur stable depuis ton achat.") + detail;
  return (
    <PillTip off={noTip} text={text}>
      <span className={`tm-pill ${pct < 0 ? "is-down" : pct > 0 ? "is-up" : "is-flat"}`}>
        {shown}%{pct !== 0 && <Arrow up={pct > 0} />}
      </span>
    </PillTip>
  );
}

export type PlayerCardProps = {
  player?: PitchPlayer;
  position: string;
  mode: DisplayMode;
  state?: { selected?: boolean; eligible?: boolean; ineligible?: boolean };
  disabled?: boolean;
  onSelect?: () => void;
  /** Opens the quick-reference player panel (click on the name). */
  onOpenPlayer?: (id: string) => void;
  /** Hover bubble on a frozen player (Figma "Hover player no transfert"); falls back to the native "Équipe figée" title. */
  frozenHint?: string;
};

/** Cards show the surname only: "Khvicha Kvaratskhelia" and "K. Kvaratskhelia" both become "Kvaratskhelia". */
export function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(" ") : name;
}

const activate = (event: KeyboardEvent, run: () => void) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); run(); } };

/** Jersey + white info card (Figma 100 x 76 card, 40 x 37 jersey). */
export function PlayerCard({ player, position, mode, state = {}, disabled, onSelect, onOpenPlayer, frozenHint }: PlayerCardProps) {
  const router = useRouter();
  if (!player) {
    return (
      <button type="button" className="tm-slot tm-slot--empty" onClick={disabled ? undefined : onSelect} disabled={disabled} aria-label={`Ajouter un joueur (${position})`}>
        <span className="tm-slot-plus">+</span>
        <span className="tm-slot-pos">{position}</span>
      </button>
    );
  }
  const cls = ["tm-slot", state.selected && "is-selected", state.eligible && "is-eligible", state.ineligible && "is-ineligible", player.frozen && "is-frozen", player.frozen && frozenHint && "has-hint"].filter(Boolean).join(" ");
  return (
    <button type="button" className={cls} onClick={disabled ? undefined : onSelect} aria-disabled={disabled || undefined} aria-pressed={state.selected} title={player.frozen && !frozenHint ? "Équipe figée" : undefined}>
      <span className="tm-jersey">
        <span
          className={player.clubId ? "tm-jersey-link" : undefined}
          role={player.clubId ? "link" : undefined}
          tabIndex={player.clubId ? 0 : undefined}
          title={player.clubId ? `Voir la page de ${player.clubName ?? "l’équipe"}` : undefined}
          onClick={player.clubId ? (e: MouseEvent) => { e.stopPropagation(); router.push(`/ligue-1/clubs/${player.clubId}`); } : undefined}
          onKeyDown={player.clubId ? (e) => activate(e, () => router.push(`/ligue-1/clubs/${player.clubId}`)) : undefined}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getJerseyImage(player.clubName)} alt="" />
        </span>
        {player.isCaptain && <span className="tm-captain" aria-label="Capitaine">C</span>}
        {player.isIncoming && <span className="tm-incoming" title="Arrivé par transfert sur cette journée" aria-label="Arrivé par transfert" />}
      </span>
      <span className="tm-card">
        <span
          className={onOpenPlayer ? "tm-card-name tm-card-name--link" : "tm-card-name"}
          role={onOpenPlayer ? "link" : undefined}
          tabIndex={onOpenPlayer ? 0 : undefined}
          title={onOpenPlayer ? "Voir la fiche du joueur" : undefined}
          onClick={onOpenPlayer ? (e: MouseEvent) => { e.stopPropagation(); onOpenPlayer(player.id); } : undefined}
          onKeyDown={onOpenPlayer ? (e) => activate(e, () => onOpenPlayer(player.id)) : undefined}
        >{surname(player.name)}</span>
        <span className="tm-card-value">{mEuro(player.value)}</span>
        <Metric player={player} mode={mode} noTip={Boolean(player.frozen && frozenHint)} />
      </span>
      {player.frozen && frozenHint && <span className="tm-help-pop tm-slot-hint" role="tooltip">{frozenHint}</span>}
    </button>
  );
}

/** Pitch markings: touchline, penalty areas, halfway line, centre circle (all measured from the 1440px frame). */
export function PitchMarkings() {
  return (
    <svg className="tm-markings" viewBox="0 0 499 646" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2">
      <path d="M22 0V626H479V0" />
      <path d="M94 0V84H410V0" />
      <path d="M205 84a50 50 0 0 0 98 0" />
      <path d="M22 291H479" />
      <circle cx="252" cy="291" r="50" />
      <path d="M94 626V495H410V626" />
      <path d="M180 626V584H323V626" />
      <path d="M205 495a50 50 0 0 1 98 0" />
    </svg>
  );
}

export function Pitch({ rows }: { rows: ReactNode[] }) {
  return (
    <div className="tm-pitch">
      <PitchMarkings />
      <div className="tm-pitch-rows">{rows.map((row, i) => <div className="tm-row" key={i}>{row}</div>)}</div>
    </div>
  );
}

export function Bench({ rows }: { rows: ReactNode[] }) {
  return (
    <div className="tm-bench">
      <div className="tm-pitch-rows">{rows.map((row, i) => <div className="tm-row tm-row--bench" key={i}>{row}</div>)}</div>
    </div>
  );
}

const modes: { id: DisplayMode; label: string }[] = [
  { id: "value", label: "Valeur" },
  { id: "speculation", label: "Marché" },
  { id: "owners", label: "Effectif" },
];

export function DisplayModeSwitch({ mode, onChange }: { mode: DisplayMode; onChange: (mode: DisplayMode) => void }) {
  return (
    <div className="tm-switch" role="tablist" aria-label="Affichage des joueurs">
      {modes.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={mode === item.id} className={mode === item.id ? "is-active" : undefined} onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
