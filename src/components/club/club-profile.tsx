import Link from "next/link";

import { getJerseyImage } from "@/lib/jersey-map";
import { PlayerPanel, type PlayerPanelData } from "@/components/team/player-panel";
import type { PlayerQuick } from "@/features/players/quick-actions";

export type ClubPlayerRow = {
  id: string; name: string; position: string; order: number; value: number; matches: number; starters: number; goals: number; ownGoals: number; assists: number; penalties: number; penaltiesMissed: number; yellow: number; red: number;
  /** Squads holding the player; null while hidden (before the end of the first Mercato). */
  squads?: number | null;
};
export type ClubFixtureTeam = { id: string; name: string; short?: string; score: number | null };
export type ClubFixture = { id: string; matchdayId: string; day: number; kickoff: string; home: ClubFixtureTeam; away: ClubFixtureTeam; postponed: boolean };
export type ClubSort = "matches" | "starters" | "goals" | "ownGoals" | "assists" | "penalties" | "penaltiesMissed" | "yellow" | "red" | "squads" | "value";

const eur = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
const when = (iso: string) => {
  const parts = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} - ${get("hour")}:${get("minute")}`;
};

const chevron = <svg className="cp-chev" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg>;
const eye = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" /><circle cx="12" cy="12" r="3" /></svg>;

/* Figma "Team Form" column order; every header carries a tooltip (PRD §26.1). */
const columns: { key: ClubSort; label?: string; icon?: string; tip: string }[] = [
  { key: "matches", label: "Matchs", tip: "Matchs joués" },
  { key: "starters", label: "Tit.", tip: "Titularisations" },
  { key: "goals", icon: "ball", tip: "Buts" },
  { key: "assists", icon: "boot", tip: "Passes décisives" },
  { key: "penalties", icon: "net", tip: "Penaltys réussis" },
  { key: "penaltiesMissed", icon: "rednet", tip: "Penaltys manqués" },
  { key: "ownGoals", icon: "csc", tip: "Buts contre son camp" },
  { key: "yellow", icon: "yellow", tip: "Cartons jaunes" },
  { key: "red", icon: "red", tip: "Cartons rouges" },
  { key: "squads", label: "Effectifs", tip: "Nombre d’effectifs qui possèdent le joueur" },
];

function HeadIcon({ name }: { name: string }) {
  if (name === "yellow") return <i className="cp-card cp-card--yellow" />;
  if (name === "red") return <i className="cp-card cp-card--red" />;
  const src = name === "rednet" ? "/images/players/rednet.png" : name === "csc" ? "/images/players/redball.png" : `/images/club/${name}.png`;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={`cp-icon cp-icon--${name}`} src={src} alt="" />;
}

type Props = {
  clubId: string;
  clubName: string;
  rows: ClubPlayerRow[];
  fixtures: ClubFixture[];
  sort?: ClubSort;
  showAll?: boolean;
  /** Base path used for the sort / "voir tout" / quick-profile links. */
  basePath?: string;
  /** Quick profile opened by the eye icon (`?apercu=<playerId>`). */
  quick?: { player: PlayerPanelData; stats: PlayerQuick | null };
};

export function ClubProfile({ clubId, clubName, rows, fixtures, sort, showAll, basePath, quick }: Props) {
  const path = basePath ?? `/ligue-1/clubs/${clubId}`;
  const link = (changes: { sort?: string; all?: boolean; apercu?: string }) => {
    const params = new URLSearchParams();
    const nextSort = "sort" in changes ? changes.sort : sort;
    const nextAll = "all" in changes ? changes.all : showAll;
    if (nextSort) params.set("sort", nextSort);
    if (nextAll) params.set("all", "1");
    if (changes.apercu) params.set("apercu", changes.apercu);
    const text = params.toString();
    return `${path}${text ? `?${text}` : ""}`;
  };
  const jersey = getJerseyImage(clubName);
  const visible = rows.filter((row) => showAll || row.matches > 0 || rows.length <= 12);
  const ordered = [...visible].sort((a, b) => (sort ? ((b[sort] ?? -1) as number) - ((a[sort] ?? -1) as number) : a.order - b.order || b.value - a.value) || a.name.localeCompare(b.name, "fr"));
  const grouped = !sort;
  return (
    <div className="cp">
      <header className="cp-hero">
        <h1>{clubName}</h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={jersey} alt="" width={96} height={96} />
        <nav aria-label="Club"><a href="#cp-effectif">Effectif</a><a href="#cp-calendrier">Calendrier</a></nav>
      </header>
      <section className="cp-table" id="cp-effectif" aria-label="Effectif">
        <div className="cp-head">
          <span className="cp-c-name">Nom</span>
          <span className="cp-c-pos">Poste</span>
          {columns.map((column) => (
            <Link key={column.key} href={link({ sort: sort === column.key ? undefined : column.key })} className="cp-c-num" title={column.tip} aria-label={`Trier par : ${column.tip}`}>
              {column.icon ? <HeadIcon name={column.icon} /> : column.label}{chevron}
            </Link>
          ))}
          <Link href={link({ sort: sort === "value" ? undefined : "value" })} className="cp-c-value" title="Valeur Marketfoot">Valeur{chevron}</Link>
        </div>
        <Link href={link({ all: !showAll })} className="cp-all">
          <span className={`cp-check${showAll ? " is-checked" : ""}`} aria-hidden="true" />
          Voir tout l’effectif
        </Link>
        {ordered.map((row, index) => (
          <div key={row.id} className={`cp-row${grouped && index > 0 && ordered[index - 1].order !== row.order ? " is-group" : ""}`}>
            <span className="cp-c-name">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={jersey} alt="" width={16} height={16} />
              <Link href={`/joueurs?player=${row.id}`} title={`Voir le profil de ${row.name}`}>{row.name}</Link>
            </span>
            <span className="cp-c-pos"><b className={`cp-pos cp-pos--${row.position}`}>{row.position}</b></span>
            <span className="cp-c-num">{row.matches}</span>
            <span className="cp-c-num">{row.starters}</span>
            <span className="cp-c-num">{row.goals}</span>
            <span className="cp-c-num">{row.assists}</span>
            <span className="cp-c-num">{row.penalties}</span>
            <span className="cp-c-num">{row.penaltiesMissed}</span>
            <span className="cp-c-num">{row.ownGoals}</span>
            <span className="cp-c-num">{row.yellow}</span>
            <span className="cp-c-num">{row.red}</span>
            <span className="cp-c-num" title={row.squads == null ? "Visible après la fin du premier Mercato" : undefined}>{row.squads ?? "—"}</span>
            <span className="cp-c-value">{eur(row.value)}</span>
            <Link href={link({ apercu: row.id })} scroll={false} className="cp-eye" title="Voir le profil rapide" aria-label={`Voir le profil rapide de ${row.name}`}>{eye}</Link>
          </div>
        ))}
        {!ordered.length && <p className="cp-empty">Aucun joueur pour ce club.</p>}
      </section>

      <section className="cp-calendar" id="cp-calendrier" aria-label="Calendrier">
        <h2 className="cp-cal-head">Calendrier</h2>
        <div className="cp-grid">
          {fixtures.map((fixture) => (
            // The whole score box opens the match (stretched link); club names open the club page (PRD §26.2).
            <div key={fixture.id} className="cp-match">
              <Link href={`/ligue-1/matchs/${fixture.id}`} className="cp-match-link" title="Voir la feuille de match" aria-label={`Voir la feuille de match J${fixture.day} : ${fixture.home.name} – ${fixture.away.name}`} />
              <span className="cp-match-meta"><b>J{fixture.day}</b><time dateTime={fixture.kickoff}>{when(fixture.kickoff)}</time></span>
              {[fixture.home, fixture.away].map((team, side) => (
                <span key={side} className="cp-team">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getJerseyImage(team.name)} alt="" width={14} height={14} />
                  <span><Link className="cp-team-link" href={`/ligue-1/clubs/${team.id}`} title={`Voir la page de ${team.name}`}>{team.short ?? team.name}</Link></span>
                  <strong>{fixture.postponed ? "" : team.score ?? ""}</strong>
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>
      {quick && <div className="cp-drawer"><PlayerPanel player={quick.player} quick={quick.stats} closeHref={link({})} /></div>}
    </div>
  );
}
