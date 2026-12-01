import Link from "next/link";
import type { ReactNode } from "react";

import { getJerseyImage } from "@/lib/jersey-map";
import type { MatchSheet, SheetPlayer, SheetTeam } from "./match-sheet-data";

type Club = { id: string; name: string };
type Props = {
  sheet: MatchSheet;
  home: Club;
  away: Club;
  kickoff: string;
  score: string;
  postponed: boolean;
  /** Team shown on phones (tabs); desktop always shows both. */
  side: "home" | "away";
  sideHref: (side: "home" | "away") => string;
  backHref: string;
};

const kilo = (value: number) => `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(Math.round(value / 1000)).toLocaleString("fr-FR")} k€`;
const arrowUp = <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#10c64a" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9 9 3M4.5 3H9v4.5" /></svg>;
const arrowDown = <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#ff2b2b" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l6 6M9 4.5V9H4.5" /></svg>;
// Goalkeeper glove (Figma "glove ×N" for saves). Drawn inline in ink until the Figma asset is exported to public/images.
const glove = (tip: string, key: string) => (
  <svg key={key} className="pf-ico lm-glove" viewBox="0 0 16 16" role="img" aria-label={tip}><title>{tip}</title>
    <path fill="currentColor" d="M5.2 15h5.9c.5 0 .9-.4.9-.9v-1.4l1.6-2.4c.3-.5.4-1 .4-1.6V5.2c0-.6-.5-1-1-1s-1 .4-1 1v2.3h-.5V3c0-.6-.5-1-1-1s-1 .4-1 1v4.3H9V2c0-.6-.5-1-1-1s-1 .4-1 1v5.3h-.5V3.2c0-.6-.5-1-1-1s-1 .4-1 1v5.9l-.9-1.1c-.4-.5-1-.5-1.4-.2-.4.3-.5.9-.2 1.3l2.3 3.4v1.6c0 .5.4.9.9.9Z" />
  </svg>
);
const chevron = <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg>;

/** Event icons: same artwork and classes as the player match history ("Historique de primes"), Figma results order. */
function Icons({ player }: { player: SheetPlayer }) {
  const items: ReactNode[] = [];
  // eslint-disable-next-line @next/next/no-img-element
  const img = (src: string, tip: string, key: string) => <img key={key} className="pf-ico" src={src} alt={tip} title={tip} />;
  const repeat = (count: number, max: number, make: (i: number) => ReactNode) => { for (let i = 0; i < Math.min(count, max); i++) items.push(make(i)); };
  repeat(player.goals, 3, (i) => img("/images/players/ball.png", "But", `g${i}`));
  repeat(player.penaltiesScored, 2, (i) => img("/images/club/net.png", "Pénalty réussi", `p${i}`));
  repeat(player.assists, 3, (i) => img("/images/players/boot.png", "Passe décisive", `a${i}`));
  repeat(player.yellow, 2, (i) => <i key={`y${i}`} className="pf-card pf-card--yellow" title="Carton jaune" />);
  repeat(player.red, 1, (i) => <i key={`r${i}`} className="pf-card pf-card--red" title="Carton rouge" />);
  repeat(player.penaltiesMissed, 2, (i) => img("/images/players/rednet.png", "Pénalty raté", `m${i}`));
  repeat(player.ownGoals, 2, (i) => img("/images/players/redball.png", "But contre son camp", `o${i}`));
  if (player.cleanSheet) items.push(img("/images/players/net.png", "Clean sheet", "cs"));
  // Saves: one glove followed by the count (Figma "glove ×2"), same for penalties saved.
  const counted = (count: number, tip: string, key: string) => {
    if (count > 0) items.push(<span key={key} className="lm-count" title={tip}>{glove(tip, `${key}i`)}{count > 1 ? `x${count}` : null}</span>);
  };
  counted(player.saves, player.saves > 1 ? `${player.saves} arrêts` : "1 arrêt", "sv");
  counted(player.penaltiesSaved, player.penaltiesSaved > 1 ? `${player.penaltiesSaved} pénaltys arrêtés` : "Pénalty arrêté", "ps");
  return <span className="pf-icons lm-icons">{items}</span>;
}

function Minutes({ player }: { player: SheetPlayer }) {
  if (!player.played) return <span className="lm-min" title="Non joué">NJ</span>;
  if (player.group === "starter" && !player.substitutedOut) return <span className="lm-min" />;
  // Same minute on both rows of a substitution (Figma): the starter's exit minute, the substitute's entry minute.
  const out = player.group === "starter";
  const minute = out ? player.minutes : player.enteredAt ?? player.minutes;
  const tip = out ? `Remplacé à la ${minute}e minute` : `Entré en jeu à la ${minute}e minute (${player.minutes} min jouées)`;
  return <span className="lm-min" title={tip}>{out ? arrowDown : arrowUp}{minute}&apos;</span>;
}

function Row({ player }: { player: SheetPlayer }) {
  const tip = player.prime === null ? undefined
    : [player.settled ? "Prime réglée" : "Prime selon le barème", ...player.lines.map((line) => `${line.label} : ${kilo(line.amount)}`)].join("\n");
  return (
    <li className="lm-row">
      <b className={`cp-pos cp-pos--${player.position}`}>{player.position}</b>
      <Link className="lm-name" href={`/joueurs?player=${player.id}`} title={`Voir le profil de ${player.name}`}>{player.name}</Link>
      <Minutes player={player} />
      <Icons player={player} />
      <span className={`lm-prime${player.prime === null ? "" : player.prime >= 0 ? " is-up" : " is-down"}`} title={tip}>{player.prime === null ? "—" : kilo(player.prime)}</span>
    </li>
  );
}

function Team({ team, club, shown }: { team: SheetTeam; club: Club; shown: boolean }) {
  return (
    <section className={`lm-team${shown ? " is-shown" : ""}`} aria-label={club.name}>
      <h2 className="lm-group">Titulaires</h2>
      <ul className="lm-list">{team.starters.map((player) => <Row key={player.id} player={player} />)}</ul>
      {!team.starters.length && <p className="lm-empty">Aucun titulaire renseigné.</p>}
      <h2 className="lm-group">Remplaçants</h2>
      <ul className="lm-list">{team.subs.map((player) => <Row key={player.id} player={player} />)}</ul>
      {!team.subs.length && <p className="lm-empty">Aucun remplaçant renseigné.</p>}
      {team.out.length > 0 && (
        <details className="lm-out">
          <summary className="lm-group">Hors groupe{chevron}</summary>
          <ul className="lm-list">{team.out.map((player) => <Row key={player.id} player={player} />)}</ul>
        </details>
      )}
    </section>
  );
}

/** Public match page (Figma "Ligue 1 - Results page"): score header, then both line-ups with events and primes. */
export function MatchSheetView({ sheet, home, away, kickoff, score, postponed, side, sideHref, backHref }: Props) {
  const date = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(kickoff));
  const clubLink = (club: Club, isAway = false) => (
    <Link className={`lm-club${isAway ? " is-away" : ""}`} href={`/ligue-1/clubs/${club.id}`} title={`Voir la page de ${club.name}`}>
      <span>{club.name}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getJerseyImage(club.name)} alt="" width={24} height={24} />
    </Link>
  );
  return (
    <>
    {/* Figma: a plain blue link on the line above the card, aligned with its left edge. */}
    <Link className="lm-back" href={backHref}>Voir le classement</Link>
    <section className="match-detail lm" aria-label="Feuille de match">
      <header className="lm-head">
        <time dateTime={kickoff}>{date.charAt(0).toUpperCase() + date.slice(1).replace(" à ", " - ").replace(":", "h")}</time>
        <h1>{clubLink(home)}<strong>{postponed ? "Reporté" : score}</strong>{clubLink(away, true)}</h1>
      </header>
      <nav className="lm-tabs" aria-label="Équipe">
        {([["home", home], ["away", away]] as const).map(([key, club]) => <Link key={key} href={sideHref(key)} scroll={false} className={side === key ? "is-active" : ""}>{club.name}</Link>)}
      </nav>
      {sheet.hasSheet ? (
        <div className="lm-teams">
          <Team team={sheet.home} club={home} shown={side === "home"} />
          <Team team={sheet.away} club={away} shown={side === "away"} />
        </div>
      ) : <p className="detail-empty lm-none" role={sheet.unavailable ? "alert" : undefined}>{sheet.unavailable ? "La feuille de match est indisponible." : "La feuille de match n’a pas encore été renseignée."}</p>}
    </section>
    </>
  );
}
