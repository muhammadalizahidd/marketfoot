import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { signOut } from "@/features/auth/actions";
import { AppHeader } from "./app-header";
import type { NextMatchTiming } from "./countdown";
import { clubCode } from "@/lib/club-codes";
import { getJerseyImage } from "@/lib/jersey-map";
import type { TopMover } from "@/data/repositories/players-repository";

export type SidebarRankingRow = { gamerId: string; rank: number; delta: number | null; username: string; wealth: number; isMe: boolean; gapBefore?: boolean };

/** Rank change: 10px figure with a 5px-wide arrow (client, 28 Nov). */
function Delta({ value }: { value: number | null }) {
  if (!value) return <span className="dl" aria-hidden="true" />;
  const up = value > 0;
  return <span className={`dl ${up ? "up" : "down"}`} title={`${up ? "+" : "-"}${Math.abs(value)} place${Math.abs(value) > 1 ? "s" : ""}`}><svg width="5" height="4" viewBox="0 0 5 4" aria-hidden="true"><path d={up ? "M2.5 0 5 4H0z" : "M2.5 4 0 0h5z"} fill="currentColor" /></svg>{Math.abs(value)}</span>;
}

const eur = (value: number, digits = 3) => `${value.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits })} M€`;
const millions = (value: number) => eur(value / 1_000_000);
const millionsTrim = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;

type AppShellProps = {
  children: ReactNode;
  username: string;
  budget: number;
  lockedAccount: number;
  rank?: number;
  wealth?: number;
  /** "Mon effectif": current market value of the squad (sum of the players' MarketFoot values). */
  squadValue?: number;
  nextMatch?: NextMatchTiming | null;
  leaderboard?: SidebarRankingRow[];
  topBuys?: TopMover[];
  topSells?: TopMover[];
  /** Period of the Top Achats / Top Ventes lists, used for the "Tout voir" links. */
  moversPeriod?: "today" | "all";
  avatarUrl?: string | null;
  /** Trophy the manager selected on the Palmarès page; the slot stays empty without one. */
  trophyImage?: string | null;
  userId?: string;
  /** Site-wide notice (maintenance freeze). Rendered in its own full-width row above the sidebar and the page, never as a column of the body. */
  notice?: ReactNode;
};

const kilo = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(Math.round(value / 1000)).toLocaleString("fr-FR")} k€`;

function Movers({ items, tone }: { items: TopMover[]; tone: "up" | "down" }) {
  return (
    <ol className="ms-rows">
      {items.map((item, index) => (
        <li key={item.id} className="ms-row ms-row--mover">
          <span className="rk">{item.rank}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ms-jersey" src={getJerseyImage(item.clubName)} alt="" width={16} height={16} />
          <span className="cl">{clubCode(item.clubName)}</span>
          <Link className="nm" href={`/joueurs?player=${item.id}`} title={`Voir le profil de ${item.name}`}>{item.name}</Link>
          <span className={`vl ${tone}`}>{item.delta ? `${kilo(item.delta)} (${item.count})` : `(${item.count})`}</span>
        </li>
      ))}
    </ol>
  );
}

export function AppShell({ children, username, budget, wealth, squadValue, nextMatch, leaderboard = [], topBuys = [], topSells = [], moversPeriod = "today", avatarUrl, trophyImage, userId, notice }: AppShellProps) {
  // Fixtures without a squad value (dev previews) fall back to the snapshot wealth minus the budget.
  const effectif = squadValue ?? (wealth !== undefined ? wealth - budget : undefined);
  return (
    <div className="ms-shell">
      <AppHeader avatarUrl={avatarUrl} username={username} profileHref={userId ? `/profil/${userId}` : "/profil"} nextMatch={nextMatch} />

      {notice ? <div className="ms-notice">{notice}</div> : null}
      <div className="ms-body">
        <aside className="ms-sidebar" aria-label="Mon espace">
          <section className="ms-account">
            <div className="ms-account-photo" aria-hidden="true">{avatarUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={avatarUrl} alt="" /> : username.slice(0, 1).toUpperCase()}</div>
            <div className="ms-account-body">
              <div className="ms-account-top">
                <Link href={userId ? `/profil/${userId}` : "/profil"} className="ms-account-name">{username}</Link>
                <Link href="/mon-espace" aria-label="Paramètres">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
                </Link>
                <form action={signOut} style={{ display: "contents" }}>
                  <button type="submit" aria-label="Se déconnecter" title="Se déconnecter">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
                  </button>
                </form>
              </div>
              <span className="ms-account-label">Mon effectif :</span>
              <div className="ms-account-value">
                <span>{effectif !== undefined ? millions(effectif) : "—"}</span>
                <span className="ms-trophy" aria-hidden="true">{trophyImage ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={trophyImage} alt="" /> : null}</span>
              </div>
              <div className="ms-account-budget"><span>Budget :</span><b>{millionsTrim(budget)}</b></div>
            </div>
          </section>

          <section className="ms-card">
            <div className="ms-card-head">Classement général <Link href="/classements">Tout voir</Link></div>
            {leaderboard.length ? (
              <ol className="ms-rows">
                {leaderboard.map((row) => (
                  <Fragment key={row.gamerId}>
                    {row.gapBefore && <li className="ms-row ms-row--gap" aria-hidden="true">···</li>}
                    <li className={`ms-row${row.isMe ? " is-me" : ""}`} aria-current={row.isMe ? "true" : undefined}>
                      <span className="rk">{row.rank}</span>
                      <Delta value={row.delta} />
                      <Link className="nm" href={`/profil/${row.gamerId}`} title={`Voir le profil de ${row.username}`}>{row.username}</Link>
                      <span className="vl">{millions(row.wealth)}</span>
                    </li>
                  </Fragment>
                ))}
              </ol>
            ) : <p className="ms-empty">Le classement apparaîtra après le premier règlement.</p>}
          </section>

          <section className="ms-card">
            <div className="ms-card-head">Top Achats <Link href={`/joueurs?view=marche&period=${moversPeriod}&sort=buys`}>Tout voir</Link></div>
            {topBuys.length ? <Movers items={topBuys} tone="up" /> : <p className="ms-empty">Les joueurs les plus achetés apparaîtront ici.</p>}
          </section>

          <section className="ms-card">
            <div className="ms-card-head">Top Ventes <Link href={`/joueurs?view=marche&period=${moversPeriod}&sort=sells`}>Tout voir</Link></div>
            {topSells.length ? <Movers items={topSells} tone="down" /> : <p className="ms-empty">Les joueurs les plus vendus apparaîtront ici.</p>}
          </section>
        </aside>

        {children}
      </div>

      <footer className="ms-footer">
        <div className="ms-footer-in">
          <span>© MarketFoot</span>
          <span>
            <Link href="/hall-of-fame">Hall of Fame</Link>
            <Link href="/classements">Classements</Link>
            <Link href="/ligue-1">Ligue 1</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
