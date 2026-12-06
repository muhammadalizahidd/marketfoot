import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PublicHeader } from "@/components/layout/public-header";
import { PitchMarkings } from "@/components/team/pitch";
import { getLandingData, type LandingPlayer } from "@/data/repositories/landing-repository";
import { AuthForm } from "@/features/auth/auth-form";
import { bonusCatalogue } from "@/lib/bonus-catalogue";
import { getJerseyImage } from "@/lib/jersey-map";
import { clubShortName } from "@/lib/names";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { marketfootRulesConfig } from "@/rules/config";
import { defaultRulesSettings } from "@/rules/settings";

import "./landing.css";

export const metadata: Metadata = {
  title: { absolute: "MARKETFOOT · Le jeu de gestion où la Ligue 1 a une valeur de marché" },
  description: "Recrutez 19 vrais joueurs de Ligue 1 avec 100 M€ virtuels. Les vrais matchs et le marché font bouger leur valeur. Gratuit, sans argent réel.",
};

const mEuro = (v: number, digits = 3) => `${(v / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits })} M€`;
const kEuro = (v: number) => `${Math.round(v / 1_000).toLocaleString("fr-FR")} k€`;
const kickoffShort = (iso: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(iso)).replace(".", "").toUpperCase();
const POSITION: Record<LandingPlayer["position"], string> = { GK: "G", DF: "D", MF: "M", FW: "A" };
const BONUS_SHORT: Record<string, string> = {
  "football-champagne": "Au moins 4 buts de vos titulaires",
  "caviar-en-stock": "Au moins 3 passes décisives",
  "la-chatte-a-dede": "Un titulaire marque sur pénalty",
  "here-we-go": "Une recrue du dernier mercato marque",
};
const FEATURED_BONUSES = bonusCatalogue.slice(0, 4).map((b) => ({ ...b, short: BONUS_SHORT[b.id] ?? b.text }));
const { primes, bonus: bonusRules, captain: captainRules } = defaultRulesSettings;
const { squad: squadRules, freeze: freezeRules, market: marketRules } = marketfootRulesConfig;

const MARKET_DRIVERS = [
  { icon: "/images/admin/events/goal.png", label: "But inscrit", value: `+${kEuro(primes.goal.FW)} à +${kEuro(primes.goal.GK)}` },
  { icon: "/images/admin/events/assist.png", label: "Passe décisive", value: `+${kEuro(primes.assist.FW)} à +${kEuro(primes.assist.GK)}` },
  { icon: "/images/admin/events/saves.png", label: "Clean sheet & arrêts", value: `+${kEuro(primes.cleanSheet.GK)} · +${kEuro(primes.save.GK)} / arrêt` },
  { icon: "/images/admin/events/red.png", label: "Cartons & malus", value: `${kEuro(primes.notPlayed)} à ${kEuro(primes.yellow.DF)}` },
];

const STEPS = [
  { title: "Recruter", when: "Une fois", text: "Choisissez 19 joueurs réels (3 G, 6 D, 5 M, 5 A) avec 100 M€ virtuels, 4 par club au maximum." },
  { title: "Préparer", when: "Avant le coup d’envoi", text: "Composition, capitaine, bonus et pronostics 1/N/2 : tout se fige au premier match de la journée." },
  { title: "Encaisser", when: "Après les matchs", text: "Les vraies performances de vos titulaires rapportent des primes, ou des malus." },
  { title: "Ajuster", when: "Entre deux journées", text: "Transferts libres ou ordres au Mercato : achats et ventes font aussi bouger les prix." },
  { title: "Grimper", when: "Toute la saison", text: "Votre richesse totale vous classe : classements, trophées et Hall of Fame." },
];

function PitchCard({ player, index }: { player: LandingPlayer; index: number }) {
  return (
    <li className="lp-slot" style={{ ["--i" as string]: index }}>
      <span className="tm-jersey">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getJerseyImage(player.club)} alt="" />
      </span>
      <span className="tm-card lp-card">
        <span className="tm-card-name">{player.name.replace(/^\S+\.\s/, "")}</span>
        <span className="tm-card-value">{mEuro(player.value)}</span>
        <span className="lp-card-club">{clubShortName(player.club)}</span>
      </span>
    </li>
  );
}

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/mon-equipe");

  const data = await getLandingData();
  const rows = (["FW", "MF", "DF", "GK"] as const).map((pos) => data.eleven.filter((p) => p.position === pos));
  const squadValue = [...data.eleven, ...data.bench].reduce((sum, p) => sum + p.value, 0);
  const order = { GK: 0, DF: 1, MF: 2, FW: 3 } as const;
  const bench = [...data.bench].sort((a, b) => order[a.position] - order[b.position] || b.value - a.value);
  const benchRows = [0, 2, 4, 6].map((i) => bench.slice(i, i + 2));
  let cardIndex = 0;

  return (
    <div className="lp">
      <PublicHeader nextMatch={data.nextMatch} />

      {data.fixtures.length > 0 && (
        <section className="lp-strip" aria-label={`Ligue 1, journée ${data.matchday}`}>
          <div className="lp-strip-in">
            <p className="lp-strip-day">J{data.matchday}</p>
            <ul>
              {data.fixtures.map((m) => (
                <li key={m.id} className="lp-fixture">
                  <time dateTime={m.kickoffAt}>{m.postponed ? "REPORTÉ" : kickoffShort(m.kickoffAt)}</time>
                  {([[m.home, m.homeScore], [m.away, m.awayScore]] as const).map(([club, goals]) => (
                    <span key={club}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={getJerseyImage(club)} alt="" width={12} height={12} />
                      <i>{clubShortName(club)}</i>
                      <b>{goals ?? "–"}</b>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <main>
        <section className="lp-hero" aria-labelledby="lp-title">
          <div className="lp-hero-copy">
            <h1 id="lp-title">Votre équipe de Ligue 1 a une <span>valeur de marché.</span></h1>
            <p className="lp-lead">Recrutez 19 vrais joueurs avec {mEuro(data.initialBudget, 0)} virtuels. Les vrais matchs et les achats de tous les managers font monter ou baisser leur prix. Gratuit, sans argent réel.</p>
          </div>

          {/* Right column spans full hero height: auth card + app-style matchday & bonus panel below it. */}
          <div id="inscription" className="lp-auth">
            <AuthForm initialMode="signin" headingLevel="h2" />

            <aside className="lp-auth-panel" aria-label="Aperçu tactique et règles clés">
              <div className="lp-panel-head">
                <strong>Préparez votre journée</strong>
                <span className="tm-badge">{data.matchday ? `J${data.matchday} · ` : ""}{mEuro(data.initialBudget, 0)}</span>
              </div>
              <div className="lp-panel-body">
                {data.nextMatch && (
                  <div className="lp-next-match">
                    <div className="lp-next-clubs">
                      <span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={getJerseyImage(data.nextMatch.home)} alt="" width={20} height={20} />
                        <b>{clubShortName(data.nextMatch.home)}</b>
                      </span>
                      <i>–</i>
                      <span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={getJerseyImage(data.nextMatch.away)} alt="" width={20} height={20} />
                        <b>{clubShortName(data.nextMatch.away)}</b>
                      </span>
                    </div>
                    <small>Coup d’envoi {kickoffShort(data.nextMatch.kickoffAt)} · gel {freezeRules.hoursBeforeKickoff} h avant</small>
                  </div>
                )}

                <ul className="lp-facts">
                  <li><b>{squadRules.size} joueurs</b><span>{squadRules.maxPlayersPerClub} max par club</span></li>
                  <li><b>Capitaine ×{captainRules.multiplier}</b><span>Primes doublées</span></li>
                  <li><b>Pronostics</b><span>Grille 1 / N / 2</span></li>
                </ul>

                <div className="lp-bonus-box">
                  <div className="lp-bonus-head">
                    <b>{bonusCatalogue.length} bonus tactiques</b>
                    <span>+{bonusRules.gainPct} % sur les primes</span>
                  </div>
                  <ul className="lp-bonus-grid">
                    {FEATURED_BONUSES.map((b) => (
                      <li key={b.id}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/images/bonus/${b.image}.png`} alt="" width={40} height={40} />
                        <span>
                          <b>{b.title}</b>
                          <small>{b.short}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="lp-panel-foot">Gratuit et récréatif · aucun argent réel · classement par richesse totale</p>
              </div>
            </aside>
          </div>

          <figure className="lp-squad">
            <figcaption className="lp-squad-tag">
              <b>L’effectif le plus cher de Ligue 1 : {mEuro(squadValue, 2)}</b>
              <span>19 joueurs, 4 par club au maximum. Avec vos {mEuro(data.initialBudget, 0)}, il faudra faire des choix.</span>
            </figcaption>
            <div className="lp-squad-field">
              <div className="tm-pitch lp-pitch">
                <PitchMarkings />
                <div className="tm-pitch-rows">
                  {rows.map((row, i) => (
                    <ul className="tm-row lp-row" key={i} aria-label={["Attaquants", "Milieux", "Défenseurs", "Gardien"][i]}>
                      {row.map((p) => <PitchCard key={p.id} player={p} index={cardIndex++} />)}
                    </ul>
                  ))}
                </div>
              </div>
              <div className="tm-bench lp-bench">
                <p className="lp-bench-title">Banc</p>
                <div className="tm-pitch-rows">
                  {benchRows.map((row, i) => (
                    <ul className="tm-row tm-row--bench lp-row" key={i} aria-label={`Remplaçants ${i + 1}`}>
                      {row.map((p) => <PitchCard key={p.id} player={p} index={cardIndex++} />)}
                    </ul>
                  ))}
                </div>
              </div>
            </div>
          </figure>
        </section>

        <section id="le-jeu" className="lp-section" aria-labelledby="lp-loop-title">
          <div className="lp-section-head lp-section-head--split">
            <div>
              <h2 id="lp-loop-title">Une saison, 34 journées, le même rythme</h2>
              <p>Chaque journée de Ligue 1 se joue en cinq temps, du recrutement au classement.</p>
            </div>
            <ul className="lp-section-pills" aria-label="Repères de la saison">
              <li><b>{data.standings.length || 18}</b><span>clubs de Ligue 1</span></li>
              <li><b>{squadRules.size}</b><span>joueurs / effectif</span></li>
              <li><b>+{bonusRules.gainPct} %</b><span>par bonus réussi</span></li>
            </ul>
          </div>
          <ol className="lp-loop">
            {STEPS.map((step, i) => (
              <li key={step.title} className="lp-step">
                <span className="lp-step-n" aria-hidden="true">{i + 1}</span>
                <span className="lp-step-when">{step.when}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="marche" className="lp-section lp-market" aria-labelledby="lp-market-title">
          <div className="lp-market-copy">
            <div className="lp-section-head">
              <h2 id="lp-market-title">Un marché de {data.playerCount} joueurs réels</h2>
              <p>Les primes et malus des vrais matchs, puis les achats et ventes de tous les managers, fixent le prix de chaque joueur. Achetez avant la hausse, vendez avant la baisse.</p>
            </div>
            <div className="lp-drivers">
              <p className="lp-drivers-title">Ce qui fait bouger primes et valeurs</p>
              <ul>
                {MARKET_DRIVERS.map((d) => (
                  <li key={d.label}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.icon} alt="" width={20} height={20} />
                    <span>{d.label}</span>
                    <b>{d.value}</b>
                  </li>
                ))}
              </ul>
              <p className="lp-drivers-foot">Plancher de cote : {mEuro(marketRules.valueFloor, 1)} · Jusqu’à {marketfootRulesConfig.transfers.quotaPerMatchday} transferts gratuits par journée.</p>
            </div>
            <Link href="/connexion?mode=inscription" className="lp-button">Commencer mon recrutement</Link>
          </div>
          <div className="lp-table">
            <p className="lp-table-title">Les joueurs les plus chers</p>
            <table>
              <thead><tr><th scope="col">Rang</th><th scope="col">Joueur</th><th scope="col">Poste</th><th scope="col">Valeur</th></tr></thead>
              <tbody>
                {data.topPlayers.map((p, i) => (
                  <tr key={p.id}>
                    <td>{i + 1}</td>
                    <td>
                      <span className="lp-player">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={getJerseyImage(p.club)} alt="" width={14} height={14} />
                        <span>{p.name}</span>
                        <small>{clubShortName(p.club)}</small>
                      </span>
                    </td>
                    <td>{POSITION[p.position]}</td>
                    <td><b>{mEuro(p.value)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="ligue-1" className="lp-section lp-duo" aria-label="Ligue 1 et classement des managers">
          <div className="lp-table">
            <p className="lp-table-title">Classement Ligue 1{data.matchday ? ` · J${data.matchday}` : ""}</p>
            <table>
              <thead><tr><th scope="col">Pos.</th><th scope="col">Équipe</th><th scope="col">J.</th><th scope="col">+/-</th><th scope="col">Pts</th></tr></thead>
              <tbody>
                {data.standings.slice(0, 8).map((row, i) => {
                  const diff = row.goalsFor - row.goalsAgainst;
                  return (
                    <tr key={row.id}>
                      <td>{i + 1}</td>
                      <td>
                        <span className="lp-player">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={getJerseyImage(row.name)} alt="" width={14} height={14} />
                          <span>{clubShortName(row.name)}</span>
                        </span>
                      </td>
                      <td>{row.played}</td>
                      <td>{diff > 0 ? `+${diff}` : diff}</td>
                      <td><b>{row.points}</b></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="lp-podium-card">
            <div className="lp-podium-head">
              <div>
                <p className="lp-table-title">Les meilleurs managers</p>
                <p className="lp-podium-sub">Top 3 du classement général · richesse totale</p>
              </div>
              <span className="lp-podium-badge">Hall of Fame</span>
            </div>
            {data.managers.length ? (
              <ol className="lp-podium">
                {[data.managers[1], data.managers[0], data.managers[2]].filter(Boolean).map((m) => (
                  <li key={m.username} className={`lp-step-${m.rank}`}>
                    <span className="lp-avatar" aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {m.avatarUrl ? <img src={m.avatarUrl} alt="" /> : m.username.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="lp-podium-name">{m.username}</span>
                    <span className="lp-podium-wealth">{mEuro(m.wealth, 2)}</span>
                    <span className="lp-podium-block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/images/trophies/overall-${m.rank}.png`} alt="" width={28} height={28} className="lp-podium-trophy" />
                      <span><span className="sr-only">Rang </span>{m.rank}</span>
                    </span>
                  </li>
                ))}
              </ol>
            ) : <p className="lp-empty">Le classement des managers apparaît après la première journée réglée.</p>}
            <div className="lp-podium-note">
              <span>Richesse = effectif + budget + compte bloqué</span>
              <Link href="/connexion?mode=inscription">Viser le classement →</Link>
            </div>
          </div>
        </section>

        <section className="lp-close" aria-labelledby="lp-close-title">
          <h2 id="lp-close-title">{data.nextMatch ? `${clubShortName(data.nextMatch.home)} – ${clubShortName(data.nextMatch.away)} arrive.` : "La prochaine journée arrive."} Votre équipe est prête&nbsp;?</h2>
          <div className="lp-close-actions">
            <Link href="/connexion?mode=inscription" className="lp-close-join">Créer mon équipe</Link>
            <Link href="/connexion" className="lp-close-signin">J’ai déjà un compte</Link>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <span>© MarketFoot · jeu gratuit, aucun argent réel</span>
        <nav aria-label="Informations légales">
          <Link href="/legal/cgu">CGU</Link>
          <Link href="/legal/confidentialite">Confidentialité</Link>
          <Link href="/legal/mentions-legales">Mentions légales</Link>
        </nav>
      </footer>
    </div>
  );
}
