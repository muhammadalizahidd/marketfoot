import Link from "next/link";

import { PriceFilter } from "./price-filter";
import { clubCode } from "@/lib/club-codes";
import { clubShortName } from "@/lib/names";
import { getJerseyImage } from "@/lib/jersey-map";
import type { PlayerTableRow, PlayersView as View, SpeculationPeriod } from "@/data/repositories/players-repository";

export type PlayersParams = {
  view: View;
  period: SpeculationPeriod;
  q?: string;
  position?: string;
  clubs: string[];
  min?: number;
  max?: number;
  sort?: string;
  dir: "asc" | "desc";
  page: number;
  size: number;
  open?: "prix" | "club" | "poste" | "filtres";
  player?: string;
};

type Props = {
  params: PlayersParams;
  rows: PlayerTableRow[];
  total: number;
  clubs: { id: string; name: string }[];
  seasonName: string;
  basePath?: string;
  /** False until the first Mercato has ended: the squad-count column then shows "—" and cannot be sorted. */
  squadsVisible?: boolean;
};

const M = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
const full = (value: number) => `${Math.round(value).toLocaleString("fr-FR").replace(/[  ]/g, " ")} €`;
const money = (value: number) => (Math.abs(value) >= 1_000_000 ? M(value) : `${Math.round(value / 1000).toLocaleString("fr-FR")} k€`);

const caret = <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg>;
const arrow = <svg className="pl-arrow" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4.5 3 3 3-3 3" /></svg>;

type Col = { key: string; label?: string; /** Mobile header label. */ short?: string; icon?: string; /** Header tooltip. */ title?: string; value: (row: PlayerTableRow) => string; /** Compact mobile value. */ mobile?: (row: PlayerTableRow) => string; sortable?: boolean };
const num = (key: keyof PlayerTableRow) => (row: PlayerTableRow) => String(row[key]);
/** "Effectifs" = number of squads owning the player (client, 28 Nov). */
const squads = (row: PlayerTableRow) => `${row.holders}`;
const generalCols: Col[] = [
  { key: "value", label: "Valeur", value: (r) => M(r.value), sortable: true },
  { key: "initialValue", label: "Valeur initiale", value: (r) => M(r.initialValue), sortable: true },
  { key: "earnings", label: "Primes", value: (r) => M(r.earnings), sortable: true },
  { key: "lastEarning", label: "Dernière Prime", value: (r) => money(r.lastEarning), sortable: true },
  { key: "holders", label: "Effectifs", value: squads, sortable: true },
  { key: "lastMercato", label: "Dernier mercato", short: "Mercato", value: (r) => money(r.lastMercato), sortable: true },
];
const performanceCols: Col[] = [
  { key: "value", label: "Valeur", value: (r) => full(r.value), mobile: (r) => M(r.value), sortable: true },
  { key: "matches", label: "Matchs", short: "J.", value: num("matches"), sortable: true },
  { key: "starters", label: "Titulaires", short: "Tit.", value: num("starters"), sortable: true },
  { key: "goals", icon: "ball", value: num("goals"), sortable: true },
  { key: "assists", icon: "boot", value: num("assists"), sortable: true },
  { key: "saves", icon: "net", title: "Arrêts", value: num("saves"), sortable: true },
  { key: "cleanSheets", icon: "cs", title: "Clean sheets", value: num("cleanSheets"), sortable: true },
  { key: "ownGoals", icon: "redball", value: num("ownGoals"), sortable: true },
  { key: "penalties", icon: "rednet", value: num("penalties"), sortable: true },
  { key: "yellow", icon: "yellow", value: num("yellow"), sortable: true },
  { key: "red", icon: "red", value: num("red"), sortable: true },
];
/** PRD §15.2 "Goalkeeper": saves and clean sheets take the place of goals and assists. */
const goalkeeperCols: Col[] = performanceCols
  .filter((col) => col.key !== "goals" && col.key !== "assists" && col.key !== "saves" && col.key !== "cleanSheets")
  .flatMap((col) => (col.key === "starters" ? [col, ...performanceCols.filter((other) => other.key === "saves" || other.key === "cleanSheets")] : [col]));
const speculationCols: Col[] = [
  { key: "value", label: "Valeur", value: (r) => M(r.value), sortable: true },
  { key: "initialValue", label: "Valeur initiale", value: (r) => M(r.initialValue), sortable: true },
  { key: "earnings", label: "Primes", value: (r) => M(r.earnings), sortable: true },
  { key: "buys", label: "Achats", value: num("buys"), sortable: true },
  { key: "sells", label: "Vente", value: num("sells"), sortable: true },
  { key: "holders", label: "Effectifs", value: squads, sortable: true },
  { key: "lastMercato", label: "Dernier mercato", short: "Mercato", value: (r) => money(r.lastMercato), sortable: true },
];

const positions: [string, string][] = [["", "Tous"], ["GK", "Gardiens"], ["DF", "Défenseurs"], ["MF", "Milieux"], ["FW", "Attaquants"]];
const periods: [SpeculationPeriod, string][] = [["all", "Depuis le début"], ["mercato", "Depuis le dernier mercato"], ["today", "Aujourd’hui"]];
const views: [View, string][] = [["general", "Général"], ["performance", "Performances"], ["speculation", "Marché"]];

function HeadIcon({ name }: { name: string }) {
  if (name === "yellow") return <i className="pl-card pl-card--yellow" />;
  if (name === "red") return <i className="pl-card pl-card--red" />;
  if (name === "cs") return <i className="pl-cs" aria-hidden="true">CS</i>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="pl-icon" src={`/images/players/${name}.png`} alt="" />;
}

export function PlayersView({ params, rows, total, clubs, seasonName, basePath = "/joueurs", squadsVisible = true }: Props) {
  const href = (changes: Partial<Record<keyof PlayersParams, string | number | string[] | undefined>>) => {
    const merged: Record<string, string | number | string[] | undefined> = { ...params, ...changes };
    const search = new URLSearchParams();
    const set = (key: string, value: string | number | string[] | undefined) => { if (value !== undefined && value !== "" && !(Array.isArray(value) && !value.length)) search.set(key, Array.isArray(value) ? value.join(",") : String(value)); };
    if (merged.view !== "general") set("view", merged.view === "speculation" ? "marche" : merged.view);
    if (merged.view === "speculation" && merged.period !== "all") set("period", merged.period);
    set("q", merged.q); set("position", merged.position); set("club", merged.clubs);
    set("min", merged.min); set("max", merged.max); set("sort", merged.sort);
    if (merged.sort && merged.dir === "asc") set("dir", "asc");
    if (Number(merged.page) > 1) set("page", merged.page);
    if (merged.size !== 10) set("size", merged.size);
    set("open", merged.open); set("player", merged.player);
    const text = search.toString();
    return `${basePath}${text ? `?${text}` : ""}`;
  };
  const sortHref = (key: string) => href({ sort: key, dir: params.sort === key && params.dir === "desc" ? "asc" : "desc", page: 1 });
  const hiddenSquads = (col: Col): Col => (squadsVisible || col.key !== "holders" ? col : { ...col, value: () => "—", sortable: false });
  const goalkeepers = params.view === "performance" && params.position === "GK";
  const cols = (params.view === "general" ? generalCols : params.view === "performance" ? (goalkeepers ? goalkeeperCols : performanceCols) : speculationCols).map(hiddenSquads);
  const pages = Math.max(1, Math.ceil(total / params.size));
  const first = total ? (params.page - 1) * params.size + 1 : 0;
  const last = Math.min(total, params.page * params.size);
  const filtersActive = { prix: params.min !== undefined || params.max !== undefined, club: params.clubs.length > 0, poste: Boolean(params.position) };
  const toggleOpen = (name: "prix" | "club" | "poste" | "filtres") => href({ open: params.open === name ? undefined : name });
  const sortedClubs = [...clubs].sort((a, b) => clubShortName(a.name).localeCompare(clubShortName(b.name), "fr"));
  const euros = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 3 })} M€`;
  /** Mobile: active filters as removable chips under the search field (Figma "Players-3"). */
  const activeChips: { key: string; label: string; href: string; jersey?: string }[] = [
    ...(params.view === "speculation" && params.period !== "all" ? [{ key: "period", label: periods.find(([id]) => id === params.period)?.[1] ?? "", href: href({ period: "all", page: 1 }) }] : []),
    ...(params.position ? [{ key: "position", label: positions.find(([code]) => code === params.position)?.[1] ?? params.position, href: href({ position: undefined, page: 1 }) }] : []),
    ...params.clubs.map((id) => { const club = clubs.find((item) => item.id === id); return { key: `club-${id}`, label: club ? clubShortName(club.name) : "Club", jersey: club ? getJerseyImage(club.name) : undefined, href: href({ clubs: params.clubs.filter((other) => other !== id), page: 1 }) }; }),
    ...(params.min !== undefined || params.max !== undefined ? [{ key: "price", label: `${params.min !== undefined ? euros(params.min) : "0 M€"} – ${params.max !== undefined ? euros(params.max) : "∞"}`, href: href({ min: undefined, max: undefined, page: 1 }) }] : []),
  ];

  return (
    <div className={`pl pl--${params.view}${goalkeepers ? " pl--gk" : ""}`}>
      <div className="pl-top">
        <nav className="pl-tabs" aria-label="Vue du catalogue">
          {views.map(([id, label]) => (
            <Link key={id} href={href({ view: id, page: 1, sort: undefined, dir: "desc" })} className={params.view === id ? "is-active" : undefined} aria-current={params.view === id ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <form className="pl-search" action={basePath} role="search">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input name="q" defaultValue={params.q} placeholder="Rechercher un joueur" aria-label="Rechercher un joueur" />
          {params.view !== "general" && <input type="hidden" name="view" value={params.view === "speculation" ? "marche" : params.view} />}
          {params.position && <input type="hidden" name="position" value={params.position} />}
          {params.clubs.length > 0 && <input type="hidden" name="club" value={params.clubs.join(",")} />}
        </form>
        <Link href={toggleOpen("filtres")} className={`pl-filterbtn${activeChips.length ? " is-active" : ""}`} aria-label="Filtres" aria-expanded={params.open === "filtres"} scroll={false}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" /></svg>
        </Link>
      </div>

      {activeChips.length > 0 && (
        <div className="pl-active" aria-label="Filtres actifs">
          {activeChips.map((chip) => (
            <Link key={chip.key} href={chip.href} className="pl-active-chip" scroll={false} aria-label={`Retirer le filtre ${chip.label}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {chip.jersey && <img src={chip.jersey} alt="" width={18} height={18} />}
              <span>{chip.label}</span>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="m8.5 8.5 7 7m0-7-7 7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></svg>
            </Link>
          ))}
        </div>
      )}

      {params.open === "filtres" && (
        <div className="pl-sheet" role="dialog" aria-modal="true" aria-label="Filtres">
          <Link href={toggleOpen("filtres")} className="pl-sheet-backdrop" aria-label="Fermer les filtres" scroll={false} />
          <div className="pl-sheet-panel">
            <span className="pl-sheet-season">{seasonName}</span>
            {params.view === "speculation" && (
              <fieldset><legend>Période</legend><div className="pl-opts">
                {periods.map(([id, label]) => <Link key={id} href={href({ period: id, page: 1 })} scroll={false} className={params.period === id ? "is-active" : undefined}>{label}</Link>)}
              </div></fieldset>
            )}
            <fieldset><legend>Prix</legend><PriceFilter min={params.min} max={params.max} openKey="filtres" /></fieldset>
            <fieldset><legend>Position</legend><div className="pl-opts">
              {positions.map(([code, label]) => <Link key={code} href={href({ position: code || undefined, page: 1 })} scroll={false} className={(params.position ?? "") === code ? "is-active" : undefined}>{label}</Link>)}
            </div></fieldset>
            <fieldset><legend>Club</legend><div className="pl-opts">
              {sortedClubs.map((club) => {
                const selected = params.clubs.includes(club.id);
                const next = selected ? params.clubs.filter((id) => id !== club.id) : [...params.clubs, club.id];
                return (
                  <Link key={club.id} href={href({ clubs: next, page: 1 })} scroll={false} className={selected ? "is-active" : undefined} aria-pressed={selected}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getJerseyImage(club.name)} alt="" width={18} height={18} />{clubShortName(club.name)}
                  </Link>
                );
              })}
            </div></fieldset>
            <Link href={toggleOpen("filtres")} className="pl-sheet-done" scroll={false}>Voir les résultats ({total})</Link>
          </div>
        </div>
      )}

      <div className="pl-filters">
        <div className="pl-chips">
          {([["prix", "Prix"], ["club", "Club"]] as const).map(([id, label]) => (
            <Link key={id} href={toggleOpen(id)} className={`pl-chip${params.open === id || filtersActive[id] ? " is-active" : ""}`}>{label}{caret}</Link>
          ))}
        </div>
        <span className="pl-season"><span className="pl-season-name">{seasonName}</span><svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg></span>
      </div>

      {params.open === "prix" && <PriceFilter min={params.min} max={params.max} />}
      {params.open === "club" && (
        <div className="pl-clubs" role="group" aria-label="Clubs">
          {[...clubs].sort((a, b) => clubShortName(a.name).localeCompare(clubShortName(b.name), "fr")).map((club) => {
            const selected = params.clubs.includes(club.id);
            const next = selected ? params.clubs.filter((id) => id !== club.id) : [...params.clubs, club.id];
            return (
              <Link key={club.id} href={href({ clubs: next, page: 1, open: "club" })} className={selected ? "is-active" : undefined} aria-pressed={selected}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getJerseyImage(club.name)} alt="" width={16} height={18} />{clubShortName(club.name)}
              </Link>
            );
          })}
        </div>
      )}
      
      <section className="pl-table" aria-label="Joueurs">
        {params.view === "speculation" ? (
          <nav className="pl-sub" aria-label="Période">
            {periods.map(([id, label]) => <Link key={id} href={href({ period: id, page: 1 })} className={params.period === id ? "is-active" : undefined}>{label}</Link>)}
          </nav>
        ) : (
          <nav className="pl-sub" aria-label="Poste">
            {positions.map(([code, label]) => <Link key={code} href={href({ position: code || undefined, page: 1 })} className={(params.position ?? "") === code ? "is-active" : undefined}>{label}</Link>)}
          </nav>
        )}
        <div className="pl-grid pl-head">
          <span className="pl-c-rank"><Link href={href({ sort: undefined, page: 1 })} className="pl-rankchip">Rang{caret}</Link></span>
          <Link href={sortHref("name")} className="pl-c-name">Nom{arrow}</Link>
          {cols.map((col) => (
            col.sortable === false
              ? <span key={col.key} data-col={col.key} className="pl-c" title="Visible après la fin du premier Mercato">{col.label}</span>
              : <Link key={col.key} data-col={col.key} href={sortHref(col.key)} className={`pl-c${params.sort === col.key ? " is-sorted" : ""}`} title={col.title} aria-label={`Trier par ${col.title ?? col.label ?? col.key}`}>
                  {col.icon ? <HeadIcon name={col.icon} /> : col.short ? <><span className="pl-l-long">{col.label}</span><span className="pl-l-short">{col.short}</span></> : col.label}{params.sort === col.key ? caret : arrow}
                </Link>
          ))}
        </div>
        {rows.length ? rows.map((row, index) => (
          <div key={row.id} className={`pl-grid pl-row${params.player === row.id ? " is-selected" : ""}`}>
            <span className="pl-c-rank">{(params.page - 1) * params.size + index + 1}</span>
            <Link href={href({ player: row.id })} className="pl-c-name" title={`Voir la fiche de ${row.name}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getJerseyImage(row.clubName)} alt="" width={16} height={16} /><b>{clubCode(row.clubName)}</b><span className="pl-nm">{row.name}</span>
            </Link>
            {cols.map((col) => <span key={col.key} data-col={col.key} className="pl-c">{col.mobile ? <><span className="pl-l-long">{col.value(row)}</span><span className="pl-l-short">{col.mobile(row)}</span></> : col.value(row)}</span>)}
          </div>
        )) : <p className="pl-empty">Aucun joueur ne correspond à ces filtres.</p>}
        <footer className="pl-foot">
          <div>
            <span className="pl-sizechip">{params.size}{caret}</span>
            <span className="pl-muted">résultats par page</span>
            <span className="pl-count">{first}-{last} de {total} résultats</span>
          </div>
          <div>
            <span className="pl-sizechip">{params.page}{caret}</span>
            <span className="pl-count">sur {pages} pages</span>
            <Link href={href({ page: Math.max(1, params.page - 1) })} aria-label="Page précédente" className="pl-step"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg></Link>
            <Link href={href({ page: Math.min(pages, params.page + 1) })} aria-label="Page suivante" className="pl-step"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg></Link>
          </div>
        </footer>
      </section>
    </div>
  );
}
