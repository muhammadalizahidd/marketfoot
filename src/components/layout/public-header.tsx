import Link from "next/link";

import { Countdown, type NextMatchTiming } from "./countdown";

/**
 * Logged-out version of the app's top menu: the same striped blue header (`.ms-header`) and mobile blue header (`.mh`),
 * with anchors into the landing page instead of the game sections, and the sign-in / sign-up actions on the right.
 */
export function PublicHeader({ nextMatch, nav = true, current }: { nextMatch?: NextMatchTiming | null; nav?: boolean; current?: "connexion" }) {
  return (
    <>
      <div className="ms-top">
        <header className="ms-header pub-header">
          <svg className="ms-header-art" viewBox="0 0 1392 102" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2">
            {[206, 718, 1242].map((x) => (
              <g key={x}>
                <line x1={x} y1="0" x2={x} y2="102" />
                <circle cx={x} cy="51" r="118" strokeOpacity="0.55" />
              </g>
            ))}
          </svg>
          <Link href="/" className="ms-logo">MarketFoot</Link>
          {nav && (
            <nav className="ms-nav pub-nav" aria-label="Découvrir MarketFoot">
              <Link href="/#le-jeu"><span className="pill">Le jeu</span></Link>
              <Link href="/#marche"><span className="pill">Le marché</span></Link>
              <Link href="/#ligue-1"><span className="pill">Ligue 1</span></Link>
            </nav>
          )}
          {nextMatch && <Countdown {...nextMatch} />}
          <div className="pub-actions">
            {current !== "connexion" && <Link href="/connexion" className="pub-signin">Se connecter</Link>}
            <Link href={current === "connexion" ? "/" : "/connexion?mode=inscription"} className="ms-fame pub-join">
              {current === "connexion" ? "Retour à l’accueil" : "Créer mon équipe"}
            </Link>
          </div>
        </header>
      </div>
      <header className="mh pub-mh">
        <Link href="/" className="mh-logo">MarketFoot</Link>
        {nextMatch && <Countdown {...nextMatch} compact />}
        {current !== "connexion" && <Link href="/connexion" className="pub-mh-signin">Connexion</Link>}
      </header>
    </>
  );
}
