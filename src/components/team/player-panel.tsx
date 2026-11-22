"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { getJerseyImage } from "@/lib/jersey-map";
import { getPlayerQuick, type PlayerQuick } from "@/features/players/quick-actions";

export type PlayerPanelData = { id: string; name: string; clubName?: string; clubId?: string; position: string; value: number; acquiredValue?: number; owners?: number; starters?: number };

const mEuro = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
const kilo = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(Math.round(value / 1000)).toLocaleString("fr-FR")} k€`;

/**
 * Quick player profile (PRD §20.9: club, name, position, goals, assists, cards, value, last scores).
 * Opens to the left of the Captain / Transfer panel, or as a drawer on the club page (`closeHref` instead of `onClose`).
 * Stats come from `quick` when the server already has them, otherwise they are fetched on open.
 */
export function PlayerPanel({ player, onClose, closeHref, quick: initial }: { player: PlayerPanelData; onClose?: () => void; closeHref?: string; quick?: PlayerQuick | null }) {
  const change = player.acquiredValue ? player.value - player.acquiredValue : undefined;
  const [fetched, setFetched] = useState<{ id: string; data: PlayerQuick | null } | null>(null);
  useEffect(() => {
    if (initial !== undefined) return;
    let live = true;
    getPlayerQuick(player.id).then((data) => { if (live) setFetched({ id: player.id, data }); }).catch(() => { if (live) setFetched({ id: player.id, data: null }); });
    return () => { live = false; };
  }, [player.id, initial]);
  const quick = initial !== undefined ? initial : fetched?.id === player.id ? fetched.data : undefined;
  return (
    <aside className="tm-player-panel" aria-label={`Fiche de ${player.name}`}>
      <header>
        <h2>{player.name}</h2>
        {closeHref ? <Link href={closeHref} aria-label="Fermer" className="tm-player-close">×</Link> : <button type="button" onClick={onClose} aria-label="Fermer">×</button>}
      </header>
      <div className="tm-player-body">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getJerseyImage(player.clubName)} alt="" />
        <dl>
          <dt>Poste</dt><dd>{player.position}</dd>
          <dt>Club</dt><dd>{player.clubId ? <Link href={`/ligue-1/clubs/${player.clubId}`} title={`Voir le profil de ${player.clubName}`}>{player.clubName}</Link> : player.clubName || "—"}</dd>
          <dt>Valeur</dt><dd>{mEuro(player.value)}</dd>
          {change !== undefined && <><dt>Variation depuis l’achat</dt><dd>{`${change > 0 ? "+" : change < 0 ? "−" : ""}${mEuro(Math.abs(change))}`}</dd></>}
          {player.owners !== undefined && <><dt>Effectifs</dt><dd>{player.owners}</dd><dt>Titulaire dans</dt><dd>{player.starters ?? 0} effectif{(player.starters ?? 0) > 1 ? "s" : ""}</dd></>}
          {quick && <>
            <dt>Buts</dt><dd>{quick.goals}</dd>
            <dt>Passes décisives</dt><dd>{quick.assists}</dd>
            <dt>Cartons</dt><dd className="tm-player-cards"><span title="Cartons jaunes">{quick.yellow}<i className="pf-card pf-card--yellow" /></span><span title="Cartons rouges">{quick.red}<i className="pf-card pf-card--red" /></span></dd>
          </>}
        </dl>
        {quick === undefined && <p className="tm-player-loading">Chargement des statistiques…</p>}
        {quick && quick.last.length > 0 && (
          <section className="tm-player-last" aria-label="Derniers scores">
            <h3>Derniers scores</h3>
            <ul>
              {quick.last.map((match) => (
                <li key={match.day}>
                  <b>J{match.day}</b>
                  <span>{match.home}</span><em className={`pf-score is-${match.result}`}>{match.homeScore}-{match.awayScore}</em><span>{match.away}</span>
                  <strong className={match.prime >= 0 ? "is-up" : "is-down"}>{kilo(match.prime)}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Link href={`/joueurs?player=${player.id}`}>Voir la fiche complète</Link>
      </div>
    </aside>
  );
}
