"use client";
import Link from "next/link";

import { useEffect, useState } from "react";

import { Bench, Pitch, PlayerCard, type PitchPlayer } from "@/components/team/pitch";
import type { HistoryRow, LineupPlayer, MatchdayCard, PlayerPrime } from "@/data/repositories/performance-repository";
import { bonusEntry } from "@/lib/bonus-catalogue";
import { useExpandSet } from "@/lib/use-expand-set";
import { loadMatchdayCards } from "./actions";

const M = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
const money = (value: number) => (Math.abs(value) >= 1_000_000 ? M(value) : `${Math.round(value / 1000).toLocaleString("fr-FR")} k€`);
const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "-" : ""}${money(Math.abs(value))}`;
const when = (iso: string) => {
  const parts = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} - ${get("hour")}h${get("minute")}`;
};
const chevron = (open: boolean) => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{open ? <path d="m3 7.5 3-3 3 3" /> : <path d="m3 4.5 3 3 3-3" />}</svg>;
const ordinal = (rank: number) => `${rank}${rank === 1 ? "er" : "ème"}`;
const letter = { GK: "G", DF: "D", MF: "M", FW: "A" } as const;

/**
 * Per-player primes of one matchday as a table (client, 29 Nov: "the table was better than the list"):
 * starters first, then the bench, each block ordered GK → DF → MF → FW, with a total per block.
 */
function PrimeTable({ starters, bench, bonus }: { starters: PlayerPrime[]; bench: PlayerPrime[]; /** Amount paid by the bonus, on its own line. */ bonus: number }) {
  const order = { GK: 0, DF: 1, MF: 2, FW: 3 } as const;
  const sorted = (list: PlayerPrime[]) => [...list].sort((x, y) => order[x.position] - order[y.position] || y.amount - x.amount);
  const tone = (value: number) => (value > 0 ? "is-up" : value < 0 ? "is-down" : "");
  const block = (label: string, list: PlayerPrime[]) => {
    const total = list.reduce((sum, item) => sum + item.amount, 0);
    return (
      <tbody key={label}>
        {sorted(list).map((p, i) => (
          <tr key={`${label}-${p.id ?? p.name}-${i}`}>
            <td><b className={`cp-pos cp-pos--${letter[p.position]}`}>{letter[p.position]}</b></td>
            <td>{p.id ? <Link href={`/joueurs?player=${p.id}`} title={`Voir le profil de ${p.name}`}>{p.name}</Link> : p.name}</td>
            <td>{label}</td>
            <td className={tone(p.amount)}>{signed(p.amount)}</td>
          </tr>
        ))}
        <tr className="gp-ptotal"><td /><td>Total {label === "Titulaire" ? "titulaires" : "banc de touche"}</td><td /><td className={tone(total)}>{signed(total)}</td></tr>
      </tbody>
    );
  };
  return (
    <section className="gp-sub gp-primes" aria-label="Primes par joueur">
      <h3>Primes par joueur</h3>
      {starters.length || bench.length ? (
        <table className="gp-ptable">
          <thead><tr><th>Poste</th><th>Joueur</th><th>Statut</th><th>Prime</th></tr></thead>
          {starters.length > 0 && block("Titulaire", starters)}
          {bonus > 0 && <tbody><tr className="gp-ptotal"><td /><td>Bonus réussi</td><td /><td className="is-up">{signed(bonus)}</td></tr></tbody>}
          {bench.length > 0 && block("Banc", bench)}
        </table>
      ) : <p className="gp-none">Aucune prime enregistrée.</p>}
    </section>
  );
}

const formation: Record<LineupPlayer["position"], number> = { FW: 3, MF: 3, DF: 4, GK: 1 };
const rowsOrder: LineupPlayer["position"][] = ["FW", "MF", "DF", "GK"];

/** Read-only pitch of a past matchday: starters on the pitch, bench beside it, each card showing the primes he earned. Players bought that matchday carry the replacement badge. */
function LineupPitch({ lineup, incoming }: { lineup: LineupPlayer[]; incoming: Set<string> }) {
  const card = (player: LineupPlayer | undefined, position: string, key: string) => {
    if (!player) return <span key={key} className="gp-pitch-gap" aria-hidden="true" />;
    const shown: PitchPlayer = { id: player.id, name: player.name, clubName: player.clubName, clubId: player.clubId, value: player.value, primes: player.primes, isCaptain: player.isCaptain, isIncoming: incoming.has(player.id) };
    return <PlayerCard key={key} player={shown} position={position} mode="primes" />;
  };
  const pitchRows = rowsOrder.map((pos) => {
    const list = lineup.filter((p) => p.isStarter && p.position === pos);
    return Array.from({ length: Math.max(formation[pos], list.length) }, (_, i) => card(list[i], pos, `${pos}-${i}`));
  });
  const benchRows = rowsOrder.map((pos) => {
    const list = lineup.filter((p) => !p.isStarter && p.position === pos);
    return Array.from({ length: Math.max(2, list.length) }, (_, i) => card(list[i], pos, `b-${pos}-${i}`));
  });
  return <div className="gp-pitch tm-field"><Pitch rows={pitchRows} /><Bench rows={benchRows} /></div>;
}

const cardOrder: { metric: MatchdayCard["metric"]; label: string }[] = [
  { metric: "result", label: "Résultat" },
  { metric: "bench", label: "Banc de touche" },
  { metric: "bonus", label: "Bonus" },
  { metric: "predictions", label: "Pronostics" },
  { metric: "honours", label: "Palmarès" },
  { metric: "transfers", label: "Transferts" },
];

/** Cards already loaded, so re-opening a row does not fetch again. */
const cardCache = new Map<string, MatchdayCard[]>();

/** Rank under a card. Ties share the rank and say so ("3e ex æquo"); a metric nobody scored on (no bonus, no transfer, no point) has no rank. */
function RankLine({ card, unranked }: { card: MatchdayCard; unranked: boolean }) {
  if (unranked) return <span className="gp-dcard-rank is-none">Non classé</span>;
  return (
    <span className="gp-dcard-rank" title={card.tied ? `${card.rank}${card.rank === 1 ? "er" : "e"} à égalité avec d’autres managers, sur ${card.total}` : `${card.rank}${card.rank === 1 ? "er" : "e"} sur ${card.total}`}>
      <b>{card.rank}<sup>{card.rank === 1 ? "er" : "e"}</sup></b>
      {card.tied && <i className="gp-tie">ex æquo</i>}
      <small>/ {card.total}</small>
    </span>
  );
}

function DayCards({ seasonId, gamerId, day, bonusTitle }: { seasonId: string; gamerId: string; day: number; bonusTitle?: string }) {
  const key = `${seasonId}:${gamerId}:${day}`;
  const [cards, setCards] = useState<MatchdayCard[] | null>(() => cardCache.get(key) ?? null);
  useEffect(() => {
    if (cardCache.has(key)) return;
    let live = true;
    loadMatchdayCards(seasonId, day, gamerId).then((list) => { cardCache.set(key, list); if (live) setCards(list); }).catch(() => { if (live) setCards([]); });
    return () => { live = false; };
  }, [key, seasonId, day, gamerId]);

  return (
    <div className="gp-dcards" aria-label={`Résultats de la journée ${day}`} aria-busy={cards === null}>
      {cardOrder.map(({ metric, label }) => {
        const card = cards?.find((item) => item.metric === metric);
        if (!card) return <article key={metric} className={`gp-dcard${cards === null ? " is-loading" : ""}`}><h3>{label}</h3><b className="gp-dcard-value">{cards === null ? "" : "—"}</b><span className="gp-dcard-rank is-none">{cards === null ? "" : "Non classé"}</span></article>;
        const bonusName = metric === "bonus" ? bonusEntry(card.bonusId)?.title ?? bonusTitle : undefined;
        const noBonus = metric === "bonus" && !card.bonusId;
        const value = metric === "honours" ? `${Math.round(card.value)} pts` : metric === "transfers" ? String(Math.round(card.value)) : noBonus ? "—" : signed(card.value);
        const tone = metric === "honours" || metric === "transfers" || noBonus ? "" : card.value > 0 ? " is-up" : card.value < 0 ? " is-down" : "";
        const unranked = noBonus || ((metric === "transfers" || metric === "honours") && card.value === 0);
        return (
          <article key={metric} className="gp-dcard">
            <h3>{label}</h3>
            <b className={`gp-dcard-value${tone}`}>{value}</b>
            {metric === "bonus" && <span className="gp-dcard-sub">{noBonus ? "Aucun bonus joué" : bonusName}</span>}
            <RankLine card={card} unranked={unranked} />
          </article>
        );
      })}
    </div>
  );
}

/**
 * "Historique": one row per settled matchday. An expanded row shows the matchday cards (value + matchday rank per metric),
 * then, for the owner only, the transfers made and the line-up pitch with the incoming players (client, 28 Nov).
 * The header arrow expands or collapses every row.
 */
export function HistoryTable({ rows, defaultOpen, seasonId, gamerId, owner }: { rows: HistoryRow[]; defaultOpen?: number; seasonId: string; gamerId: string; owner: boolean }) {
  const rowsOpen = useExpandSet(rows.map((row) => row.day), defaultOpen ? [defaultOpen] : []);
  return (
    <section className="gp-box gp-history" aria-label="Historique">
      <h2 className="gp-head">Historique</h2>
      <div className="gp-table">
        <div className="gp-hrow gp-hhead">
          <span>J</span><span>Période</span><span>Classement journée</span><span>Performances</span><span>Pronostics</span><span>Gains totaux</span><span>Trophées</span>
          <button type="button" className="chev" aria-expanded={rowsOpen.allOpen} aria-label={rowsOpen.allOpen ? "Replier toutes les journées" : "Déplier toutes les journées"} title={rowsOpen.allOpen ? "Tout replier" : "Tout déplier"} onClick={rowsOpen.toggleAll} disabled={!rows.length}>{chevron(rowsOpen.allOpen)}</button>
        </div>
        {rows.length ? rows.map((row) => {
          const expanded = rowsOpen.isOpen(row.day);
          const incoming = new Set(row.transfers.map((t) => t.boughtId).filter((id): id is string => Boolean(id)));
          return (
            <div key={row.day} className={`gp-item${expanded ? " is-open" : ""}`}>
              <button type="button" className="gp-hrow" aria-expanded={expanded} onClick={() => rowsOpen.toggle(row.day)}>
                <b>J{row.day}</b>
                <span>{row.rank ? ordinal(row.rank) : "—"} {row.rankDelta ? <i className={row.rankDelta > 0 ? "is-up" : "is-down"}>{row.rankDelta > 0 ? "↗ + " : "↘ - "}{Math.abs(row.rankDelta)}</i> : null}</span>
                <span>{row.dayRank ? ordinal(row.dayRank) : "—"}</span>
                <span>{money(row.starters)}</span>
                <span>{money(row.predictions)}</span>
                <span>{money(row.total)}</span>
                <span>{row.trophies.length ? row.trophies.join(", ") : "-"}</span>
                <span className="chev">{chevron(expanded)}</span>
              </button>
              {expanded && (
                <div className="gp-detail">
                  <DayCards seasonId={seasonId} gamerId={gamerId} day={row.day} bonusTitle={row.bonus?.title} />
                  {owner && (
                    <section className="gp-sub gp-transfers">
                      <h3>Transferts</h3>
                      {row.transfers.length ? <ul>{row.transfers.map((t, i) => (
                        <li key={i}>
                          <i className={`gp-kind gp-kind--${t.kind}`}>{t.kind}</i><time>{when(t.at)}</time>
                          <span>{t.sold} ({M(t.soldValue)})</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0b5fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6" /></svg><span>{t.bought} ({M(t.boughtValue)})</span>
                          <em className={t.delta >= 0 ? "is-up" : "is-down"}>{t.delta >= 0 ? "+" : "-"}{M(Math.abs(t.delta))}</em>
                        </li>))}</ul> : <p className="gp-none">Aucun transfert sur cette journée.</p>}
                    </section>
                  )}
                  {owner && row.lineup.length > 0 && (
                    <section className="gp-sub gp-lineup" aria-label={`Composition de la journée ${row.day}`}>
                      <h3>Composition{incoming.size > 0 && <span className="gp-legend"><i className="tm-incoming" aria-hidden="true" />Arrivé par transfert</span>}</h3>
                      <LineupPitch lineup={row.lineup} incoming={incoming} />
                    </section>
                  )}
                  {owner && <PrimeTable starters={row.startersDetail} bench={row.benchDetail} bonus={row.bonus?.amount ?? 0} />}
                </div>
              )}
            </div>
          );
        }) : <p className="gp-none">Aucune journée réglée pour le moment.</p>}
      </div>
    </section>
  );
}
