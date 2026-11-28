import Link from "next/link";

import type { Performance } from "@/data/repositories/performance-repository";
import { HistoryTable } from "./history-table";

const M = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
const money = (value: number) => (Math.abs(value) >= 1_000_000 ? M(value) : `${Math.round(value / 1000).toLocaleString("fr-FR")} k€`);

const triangle = (down = false) => <svg width="9" height="6" viewBox="0 0 9 6" fill="currentColor" aria-hidden="true">{down ? <path d="M0 0h9L4.5 5.2z" /> : <path d="M4.5 0 9 5.2H0z" />}</svg>;

/** Standings tab each rank card opens (the market tab is "marche" in URLs). */
const rankTab = { general: "general", primes: "primes", predictions: "predictions", bench: "bench", speculation: "marche", honours: "honours" } as const;
const cardValue = (card: Performance["ranks"][number]) => card.value === null ? "" : card.metric === "honours" ? `${Math.round(card.value)} pts` : card.metric === "general" ? M(card.value) : `${card.value < 0 ? "- " : ""}${money(Math.abs(card.value))}`;

/** Rank cards: rank and its change on one line, the metric value underneath; each card opens the matching standings (client, 28 Nov). */
function RankCards({ ranks, seasonId }: { ranks: Performance["ranks"]; seasonId: string }) {
  return (
    <div className="gp-ranks">
      {ranks.map((card) => (
        <Link key={card.label} className="gp-rank" href={`/classements?tab=${rankTab[card.metric]}&season=${seasonId}`} title={`Voir le ${card.label.toLowerCase()}`}>
          <h3>{card.label}</h3>
          <div className="gp-rank-line">
            <b>{card.rank === null ? "—" : <>{card.rank}<sup>{card.rank === 1 ? "er" : "e"}</sup></>}</b>
            {card.delta !== null && card.delta !== 0 && <span className={card.delta > 0 ? "is-up" : "is-down"}>{triangle(card.delta < 0)}{Math.abs(card.delta)}</span>}
          </div>
          <span className="gp-rank-value">{cardValue(card)}</span>
        </Link>
      ))}
    </div>
  );
}

function Evolution({ points, total, days }: { points: Performance["evolution"]; total: number; days: number }) {
  const width = 854, height = 108, columns = Math.max(days, 34), step = width / columns;
  const x = (day: number) => (day - 0.5) * step;
  const y = (rank: number) => (total <= 1 ? height / 2 : ((rank - 1) / (total - 1)) * height);
  return (
    <section className="gp-box gp-evo" aria-label="Évolution au classement">
      <h2 className="gp-head">Évolution au classement</h2>
      <div className="gp-evo-plot">
        <span className="gp-evo-top">1er</span><span className="gp-evo-bottom">Dernier</span>
        <svg width={width} height={height + 34} viewBox={`0 -8 ${width} ${height + 34}`} role="img" aria-label="Rang général par journée">
          {Array.from({ length: 7 }, (_, i) => <line key={i} x1="0" x2={width} y1={i * 18} y2={i * 18} stroke="#ececec" />)}
          {points.length > 1 && <polyline fill="none" stroke="#1565ff" strokeWidth="1.5" points={points.map((p) => `${x(p.day)},${y(p.rank)}`).join(" ")} />}
          {points.map((p) => (
            <g key={p.day}>
              <circle cx={x(p.day)} cy={y(p.rank)} r="3" fill="#1565ff" />
              <text x={x(p.day)} y={y(p.rank) + (p.rank > total / 2 ? 12 : -6)} fontSize="7" textAnchor="middle" fill="#333">{p.rank}</text>
            </g>
          ))}
          {Array.from({ length: columns }, (_, i) => <text key={i} x={x(i + 1)} y={height + 22} fontSize="7" textAnchor="middle" fill="#777">J{i + 1}</text>)}
        </svg>
      </div>
    </section>
  );
}

export function PerformanceView({ data, gamerId, owner = true, openDay }: { data: Performance; gamerId: string; owner?: boolean; openDay?: number }) {
  return (
    <>
      <RankCards ranks={data.ranks} seasonId={data.seasonId} />
      <Evolution points={data.evolution} total={data.totalGamers} days={data.days.length} />
      <HistoryTable rows={data.history} defaultOpen={openDay} seasonId={data.seasonId} gamerId={gamerId} owner={owner} />
    </>
  );
}
