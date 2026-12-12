"use client";

import { useExpandSet } from "@/lib/use-expand-set";

import Link from "next/link";

import type { MatchRow } from "@/data/repositories/player-profile-repository";

const kilo = (value: number) => `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(Math.round(value / 1000)).toLocaleString("fr-FR")} k€`;
const date = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "Europe/Paris" }).format(new Date(iso));
const chevron = (open: boolean) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{open ? <path d="m3 7.5 3-3 3 3" /> : <path d="m3 4.5 3 3 3-3" />}</svg>
);
const arrowUp = <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#10c64a" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9 9 3M4.5 3H9v4.5" /></svg>;
const arrowDown = <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#ff2b2b" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l6 6M9 4.5V9H4.5" /></svg>;

function Icons({ row }: { row: MatchRow }) {
  const items: React.ReactNode[] = [];
  const tips: Record<string, string> = { ball: "But", boot: "Passe décisive", redball: "But contre son camp" };
  // eslint-disable-next-line @next/next/no-img-element
  const img = (name: string, key: string) => <img key={key} className="pf-ico" src={`/images/players/${name}.png`} alt={tips[name]} title={tips[name]} />;
  // Same order as the match sheets: goal, assist, yellow card, red card, own goal (then clean sheet).
  for (let i = 0; i < Math.min(row.goals, 3); i++) items.push(img("ball", `g${i}`));
  for (let i = 0; i < Math.min(row.assists, 3); i++) items.push(img("boot", `a${i}`));
  for (let i = 0; i < Math.min(row.yellow, 3); i++) items.push(<i key={`y${i}`} className="pf-card pf-card--yellow" title="Carton jaune" />);
  for (let i = 0; i < Math.min(row.red, 2); i++) items.push(<i key={`r${i}`} className="pf-card pf-card--red" title="Carton rouge" />);
  for (let i = 0; i < Math.min(row.ownGoals, 2); i++) items.push(img("redball", `o${i}`));
  if (row.cleanSheet) items.push(<i key="cs" className="pf-cs" title="Clean sheet" aria-label="Clean sheet" role="img">CS</i>);
  return <span className="pf-icons">{items}</span>;
}

/** "Historique de primes": per-matchday bar chart plus the expandable match-by-match table (Figma "Player Form"). */
export function PrimeHistory({ rows, chart, matchdays = 34, defaultOpen }: { rows: MatchRow[]; chart: { day: number; amount: number }[]; matchdays?: number; defaultOpen?: number }) {
  const rowsOpen = useExpandSet(rows.map((row) => row.day), defaultOpen ? [defaultOpen] : []);
  // Figma axis: 18 px per +200 k€ above zero and 18 px per -100 k€ below it (losses are drawn twice as tall).
  const unit = 18;
  const posTop = Math.max(800_000, Math.ceil(Math.max(0, ...chart.map((c) => c.amount)) / 200_000) * 200_000);
  const negBottom = Math.min(-200_000, Math.floor(Math.min(0, ...chart.map((c) => c.amount)) / 100_000) * 100_000);
  const posTicks = Array.from({ length: posTop / 200_000 }, (_, i) => posTop - i * 200_000);
  const negTicks = Array.from({ length: -negBottom / 100_000 }, (_, i) => -(i + 1) * 100_000);
  const ticks = [...posTicks, 0, ...negTicks];
  const height = (ticks.length - 1) * unit;
  const zero = posTicks.length * unit;
  const barHeight = (amount: number) => Math.max(2, amount >= 0 ? (amount / 200_000) * unit : (-amount / 100_000) * unit);
  const byDay = new Map(chart.map((c) => [c.day, c.amount]));
  const days = Math.max(matchdays, ...chart.map((c) => c.day));
  return (
    <section className="pf-card-box pf-history" aria-label="Historique de primes">
      <h2 className="pf-card-head">Historique de primes</h2>
      <div className="pf-chart" style={{ height: height + 82 }}>
        <ul className="pf-yaxis" style={{ height }}>{ticks.map((t, i) => <li key={t} style={{ top: i * unit }}>{t === 0 ? "0 €" : kilo(t)}</li>)}</ul>
        <div className="pf-plot" style={{ height }}>
          {ticks.map((t, i) => <i key={t} className="pf-grid" style={{ top: i * unit }} />)}
          <div className="pf-bars" style={{ gridTemplateColumns: `repeat(${days}, 1fr)` }}>
            {Array.from({ length: days }, (_, i) => {
              const amount = byDay.get(i + 1);
              const h = amount === undefined ? 0 : barHeight(amount);
              return (
                <span key={i} className="pf-col">
                  {amount !== undefined && amount !== 0 && (
                    <button type="button" aria-label={`J${i + 1} : ${kilo(amount)}`} onClick={() => rowsOpen.toggle(i + 1)}
                      className={`pf-bar ${amount >= 0 ? "is-up" : "is-down"}${rowsOpen.isOpen(i + 1) ? " is-selected" : ""}`}
                      style={amount >= 0 ? { bottom: height - zero, height: h } : { top: zero, height: h }} />
                  )}
                </span>
              );
            })}
          </div>
        </div>
        <div className="pf-xaxis" style={{ top: height + 31 }}><span>Gains</span><div style={{ gridTemplateColumns: `repeat(${days}, 1fr)` }}>{Array.from({ length: days }, (_, i) => <b key={i}>J{i + 1}</b>)}</div></div>
      </div>

      <div className="pf-matches">
        <div className="pf-mhead"><span>J</span><span>Date</span><span className="c-match">Match</span><span>Min.</span><span>Bonus/Malus</span><span className="c-dot">Primes<button type="button" className="pf-chev" aria-expanded={rowsOpen.allOpen} aria-label={rowsOpen.allOpen ? "Replier toutes les lignes" : "Déplier toutes les lignes"} title={rowsOpen.allOpen ? "Tout replier" : "Tout déplier"} onClick={rowsOpen.toggleAll}>{chevron(rowsOpen.allOpen)}</button></span></div>
        {rows.length ? rows.map((row) => {
          const expanded = rowsOpen.isOpen(row.day);
          return (
            <div key={row.day} className={`pf-mrow${expanded ? " is-open" : ""}`}>
              <div className="pf-mline">
                <b>J{row.day}</b>
                <span>{date(row.kickoff)}</span>
                <span className="c-match"><Link className="pf-team" href={`/ligue-1/clubs/${row.homeId}`} title={`Voir la page de ${row.home}`}>{row.home}</Link><Link className={`pf-score is-${row.result}`} href={row.matchHref} title="Voir la feuille de match">{row.homeScore}-{row.awayScore}</Link><Link className="pf-team" href={`/ligue-1/clubs/${row.awayId}`} title={`Voir la page de ${row.away}`}>{row.away}</Link></span>
                <span className="c-min" title={!row.played ? "Non joué" : !row.started ? "Entré en jeu" : row.substitutedOut ? "Remplacé" : "Match complet"}>{!row.played ? "NJ" : row.started && !row.substitutedOut ? null : <>{row.started ? arrowDown : arrowUp}{row.minutes}&apos;</>}</span>
                <span className="c-ico"><Icons row={row} /></span>
                <span className={`c-dot${row.total > 0 ? " is-up" : row.total < 0 ? " is-down" : ""}`} title={row.settled === false ? "Provisoire : journée pas encore réglée (barème actuel)" : undefined}>{kilo(row.total)}<button type="button" className="pf-chev" aria-expanded={expanded} aria-label={`Détail de la journée ${row.day}`} onClick={() => rowsOpen.toggle(row.day)}>{chevron(expanded)}</button></span>
              </div>
              {expanded && (
                <ul className="pf-lines">{row.lines.map((line) => <li key={line.key}><span>{line.label}</span><b>{kilo(line.amount)}</b></li>)}</ul>
              )}
            </div>
          );
        }) : <p className="pf-empty">Aucun match joué cette saison.</p>}
      </div>
    </section>
  );
}
