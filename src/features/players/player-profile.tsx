import Link from "next/link";

import { getJerseyTrimImage } from "@/lib/jersey-map";
import { clubShortName } from "@/lib/names";
import type { ActivityEvent, PlayerProfile } from "@/data/repositories/player-profile-repository";
import { PrimeHistory } from "./prime-history";
import { ValueChart } from "./value-chart";

/** Platform money standard: millions with 3 decimals ("18,620 M€"), thousands as "520 k€". */
const M = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
const amount = (value: number) => (Math.abs(value) >= 1_000_000 ? M(Math.abs(value)) : `${Math.round(Math.abs(value) / 1000).toLocaleString("fr-FR")} k€`);
/** "+ 4,270 M€" / "+ 520 k€" as drawn in the summary cards. */
const spaced = (value: number) => `${value > 0 ? "+ " : value < 0 ? "- " : ""}${amount(value)}`;
const tone = (value: number) => (value > 0 ? "is-up" : value < 0 ? "is-down" : "");
const posLabel = { GK: "GAR", DF: "DEF", MF: "MIL", FW: "ATT" } as const;
const count = (value: number) => value.toLocaleString("fr-FR").replace(/ /g, " ");

const homeIcon = <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3 2 11.5V21h7v-6h6v6h7v-9.5z" /></svg>;
export function Breadcrumb({ clubId, club, player, detail, playerHref, backHref }: { clubId: string; club: string; player: string; detail?: boolean; playerHref: string; backHref: string }) {
  return (
    <nav className="pf-crumbs" aria-label="Fil d’Ariane">
      <Link href={backHref} aria-label="Joueurs">{homeIcon}</Link>
      <span>/</span><Link href={`/ligue-1/clubs/${clubId}`} title={`Voir le profil de ${club}`}>{club}</Link>
      <span>/</span>{detail ? <Link href={playerHref}>{player}</Link> : <em>{player}</em>}
      {detail && <><span>/</span><em>Détails</em></>}
    </nav>
  );
}

/* Stat-strip pictograms (Figma "Player Form": 24 px light-blue boxes). */
const pitch = <svg width="20" height="11" viewBox="0 0 20 11" fill="none" stroke="#1565ff" strokeWidth="1" aria-hidden="true"><rect x="0.5" y="0.5" width="19" height="10" rx="1" /><path d="M10 0.5v10" /><circle cx="10" cy="5.5" r="1.8" /><rect x="0.5" y="3" width="3" height="5" /><rect x="16.5" y="3" width="3" height="5" /></svg>;
const notPlayed = <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#1565ff" strokeWidth="1.6" aria-hidden="true"><circle cx="6" cy="6" r="4.9" /><path d="M2.6 2.6l6.8 6.8" /></svg>;
// eslint-disable-next-line @next/next/no-img-element
const png = (name: string) => <img className="pf-sico-img" src={`/images/players/${name}.png`} alt="" />;

function StatStrip({ perf }: { perf: PlayerProfile["perf"] }) {
  const tiles: [React.ReactNode, number, string, string][] = [
    [pitch, perf.played, "Matchs joués", "Matchs joués"],
    [pitch, perf.started, "Titulaires", "Matchs commencés comme titulaire"],
    [notPlayed, perf.notPlayed, "Non joué", "Matchs de son club sans jouer"],
    [png("ball"), perf.goals, "Buts inscrits", "But"],
    [png("boot"), perf.assists, "Passes décisives", "Passe décisive"],
    [png("net"), perf.penalties, "Pénalty réussi", "Penalty réussi"],
    [png("rednet"), perf.penaltiesMissed, "Pénalty manqué", "Penalty manqué"],
    [png("redball"), perf.ownGoals, "CSC", "But contre son camp"],
  ];
  return (
    <ul className="pf-stats" aria-label="Statistiques de la saison">
      {tiles.map(([icon, value, label, tip]) => (
        <li key={label} title={tip}><span className="pf-sico">{icon}</span><b>{value}</b><span>{label}</span></li>
      ))}
      <li className="pf-stat-cards" title="Cartons jaunes et rouges">
        <span className="pf-sico"><i className="pf-card pf-card--yellow" /><i className="pf-card pf-card--red" /></span>
        <b>{perf.yellow}</b><span>Jaunes</span><b>{perf.red}</b><span>Rouge</span>
      </li>
    </ul>
  );
}

const flowUp = <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1.2 6.8 5.6 2.4" stroke="#1d7a2f" strokeWidth="1.4" /><path d="M7.2 0.8v4.6L2.6 0.8z" fill="#1d7a2f" /></svg>;
const flowDown = <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1.2 1.2l4.4 4.4" stroke="#a3121c" strokeWidth="1.4" /><path d="M7.2 7.2H2.6l4.6-4.6z" fill="#a3121c" /></svg>;

/** Today's purchases/sales with the season totals ("Aujourd'hui" block / "Flux du jour" card). */
function Flow({ market }: { market: PlayerProfile["market"] }) {
  return (
    <ul className="pf-flow">
      <li><i className="pf-flow-ico is-up">{flowUp}</i><span><b>{count(market.todayBuys)}</b> achat{market.todayBuys > 1 ? "s" : ""}</span><em>{count(market.buys)} sur la saison</em></li>
      <li><i className="pf-flow-ico is-down">{flowDown}</i><span><b>{count(market.todaySells)}</b> vente{market.todaySells > 1 ? "s" : ""}</span><em>{count(market.sells)} sur la saison</em></li>
    </ul>
  );
}

function Squads({ squads }: { squads: PlayerProfile["squads"] }) {
  return squads
    ? <div><dt>Effectifs</dt><dd title={`Dans ${squads.holders} effectifs`}>{count(squads.holders)}</dd></div>
    : <div><dt>Effectifs</dt><dd title="Visible après la fin du premier Mercato">—</dd></div>;
}

type Props = { profile: PlayerProfile; basePath?: string; query?: Record<string, string | undefined>; defaultOpen?: number };

export function PlayerProfileView({ profile, basePath = "/joueurs", query = {}, defaultOpen }: Props) {
  const owned = profile.owned;
  const name = `${profile.firstName} ${profile.lastName}`.trim();
  const rest = new URLSearchParams(Object.entries(query).filter(([, v]) => v) as [string, string][]);
  const detailHref = `${basePath}?${new URLSearchParams({ ...Object.fromEntries(rest), player: profile.id, detail: "activity" })}`;
  const clubHref = `/ligue-1/clubs/${profile.club.id}`;
  const clubTip = `Voir le profil de ${profile.club.short}`;
  const date = owned ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "Europe/Paris" }).format(new Date(owned.acquiredAt)) : "";
  const time = owned ? new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(owned.acquiredAt)).replace(":", "h") : "";
  return (
    <div className="pf">
      <Breadcrumb clubId={profile.club.id} club={clubShortName(profile.club.name) || profile.club.short} player={profile.lastName} playerHref="#" backHref={`${basePath}${rest.size ? `?${rest}` : ""}`} />

      <header className="pf-banner" style={{ backgroundImage: "url(/images/player/banner.jpg)" }}>
        <Link href={clubHref} title={clubTip} aria-label={clubTip} className="pf-shirt-link">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pf-shirt" src={getJerseyTrimImage(profile.club.name)} alt="" width={190} />
        </Link>
        <div className="pf-name">
          <span>{profile.firstName}</span>
          <h1>{profile.lastName.toUpperCase()}</h1>
          <p className="pf-tags"><Link href={clubHref} title={clubTip}>{profile.club.code}</Link><b>{posLabel[profile.position]}</b></p>
          <p className="pf-form" aria-label="Forme récente">{profile.form.map((r, i) => <b key={i} className={`is-${r}`} title={r === "V" ? "Victoire" : r === "N" ? "Match nul" : "Défaite"}>{r}</b>)}</p>
        </div>
        <div className="pf-price">
          <strong>{M(profile.value)}</strong>
          <span className={`pf-delta ${profile.changePct < 0 ? "is-down" : ""}`} title="Évolution depuis la valeur initiale">
            <svg width="9" height="6" viewBox="0 0 9 6" fill="currentColor" aria-hidden="true">{profile.changePct < 0 ? <path d="M0 0h9L4.5 5.2z" /> : <path d="M4.5 0 9 5.2H0z" />}</svg>
            {Math.abs(profile.changePct).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
          </span>
        </div>
      </header>

      {!profile.active && <p className="pf-left" role="note">Ce joueur n’est plus en Ligue 1, sa valeur ne peut plus évoluer.</p>}

      <StatStrip perf={profile.perf} />

      {owned ? (
        <div className="pf-owned">
          <div className="pf-col">
            <section className="pf-card-box" aria-label="Valeur dans mon effectif">
              <h2 className="pf-card-head">Valeur dans mon effectif</h2>
              <dl>
                <div><dt>Achat le {date} à {time}</dt><dd>{M(owned.acquiredValue)}</dd></div>
                <div><dt>Primes</dt><dd className={tone(profile.primesSincePurchase) || "is-up"} title="Primes gagnées depuis mon achat">{spaced(profile.primesSincePurchase)}</dd></div>
                <div><dt>Mercato</dt><dd className="is-blue" title="Effet des Mercatos depuis mon achat">{spaced(profile.mercatoSincePurchase)}</dd></div>
              </dl>
            </section>
            <section className="pf-card-box" aria-label="Marketfoot">
              <h2 className="pf-card-head">Marketfoot<Link href={detailHref}>Voir l’activité en détail</Link></h2>
              <dl>
                <Squads squads={profile.squads} />
                <div><dt>Valeur initale</dt><dd>{M(profile.initialValue)}</dd></div>
                <div><dt>Total mercato</dt><dd className="is-blue">{spaced(profile.mercatoTotal)}</dd></div>
                <div><dt>Total Primes</dt><dd className={tone(profile.primes) || "is-up"}>{spaced(profile.primes)}</dd></div>
              </dl>
            </section>
          </div>
          <div className="pf-col">
            <section className="pf-card-box pf-flux" aria-label="Flux du jour">
              <h2 className="pf-card-head">Flux du jour</h2>
              <Flow market={profile.market} />
            </section>
            <ValueChart points={profile.matchdayValues} purchase={{ index: owned.chartIndex, value: owned.acquiredValue }} />
          </div>
        </div>
      ) : (
        <div className="pf-pair">
          <section className="pf-card-box" aria-label="Valeur Marketfoot">
            <h2 className="pf-card-head">Valeur Marketfoot</h2>
            <dl>
              <div><dt>Valeur initale</dt><dd>{M(profile.initialValue)}</dd></div>
              <Squads squads={profile.squads} />
              <div><dt>Primes</dt><dd className={tone(profile.primes) || "is-up"}>{spaced(profile.primes)}</dd></div>
              <div><dt>Marché</dt><dd className="is-blue" title="Achats, ventes et Mercatos cumulés">{spaced(profile.marketTotal)}</dd></div>
            </dl>
          </section>
          <section className="pf-card-box" aria-label="Activité sur le marché">
            <h2 className="pf-card-head">Activité sur le marché<Link href={detailHref}>Voir les détails</Link></h2>
            <dl>
              <div><dt>Total mercato</dt><dd className="is-blue">{spaced(profile.mercatoTotal)}</dd></div>
              <div><dt>Total primes</dt><dd className={tone(profile.primes) || "is-up"}>{spaced(profile.primes)}</dd></div>
            </dl>
            <div className="pf-today-box"><h3>Aujourd’hui</h3><Flow market={profile.market} /></div>
          </section>
        </div>
      )}

      <PrimeHistory rows={profile.rows} chart={profile.chart} defaultOpen={defaultOpen} />
      <span className="sr-only">{name}</span>
    </div>
  );
}

export type ActivityFilter = "tout" | "achats" | "ventes" | "primes" | "mercato";
const tabs: [ActivityFilter, string][] = [["tout", "Tout"], ["achats", "Achats"], ["ventes", "Ventes"], ["primes", "Primes"], ["mercato", "Mercato"]];
const kindOf: Record<ActivityFilter, ActivityEvent["kind"] | null> = { tout: null, achats: "achat", ventes: "vente", primes: "primes", mercato: "mercato" };
const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export function PlayerActivityView({ player, filter, basePath = "/joueurs", query = {} }: { player: { id: string; firstName: string; lastName: string; clubId: string; clubName?: string; clubShort: string; events: ActivityEvent[] }; filter: ActivityFilter; basePath?: string; query?: Record<string, string | undefined> }) {
  const events = player.events.filter((event) => !kindOf[filter] || event.kind === kindOf[filter]);
  const href = (next: ActivityFilter) => `${basePath}?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(query).filter(([, v]) => v)) as Record<string, string>), player: player.id, detail: "activity", ...(next === "tout" ? {} : { filter: next }) })}`;
  const groups = new Map<string, ActivityEvent[]>();
  for (const event of events) { const key = dayFmt.format(new Date(event.at)); groups.set(key, [...(groups.get(key) ?? []), event]); }
  const profileHref = `${basePath}?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(query).filter(([, v]) => v)) as Record<string, string>), player: player.id })}`;
  return (
    <div className="pf pf--activity">
      <Breadcrumb clubId={player.clubId} club={clubShortName(player.clubName ?? "") || player.clubShort} player={player.lastName} detail playerHref={profileHref} backHref={`${basePath}${Object.keys(query).filter((k) => query[k] && !["variant"].includes(k)).length ? `?${new URLSearchParams(Object.entries(query).filter(([k, v]) => v && k !== "variant") as [string, string][])}` : ""}`} />
      <nav className="pl-sub pf-tabs" aria-label="Type de mouvement">
        {tabs.map(([id, label]) => <Link key={id} href={href(id)} className={filter === id ? "is-active" : undefined}>{label}</Link>)}
      </nav>
      <div className="pf-ledger">
        <div className="pf-lhead"><span>Date</span><span>Mouvement</span><span>Impact +/-</span><span>Valeur joueur</span></div>
        {groups.size ? [...groups.entries()].map(([day, list]) => (
          <section key={day}>
            <h3 className="pf-day">{day}</h3>
            {list.map((event) => (
              <div key={event.id} className="pf-event">
                <span>{timeFmt.format(new Date(event.at)).replace(":", ":")}</span>
                <span><i className={`pf-chip pf-chip--${event.kind}`}>{event.label}</i></span>
                <b className={event.impact >= 0 ? "is-up" : "is-down"}>{event.impact >= 0 ? "+" : "-"}{amount(event.impact)}</b>
                <span className="pf-val">{M(event.value)}</span>
              </div>
            ))}
          </section>
        )) : <p className="pf-empty">Aucun mouvement enregistré pour ce joueur.</p>}
      </div>
    </div>
  );
}
