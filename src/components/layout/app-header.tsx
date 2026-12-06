import Link from "next/link";

import { Countdown, type NextMatchTiming } from "./countdown";
import { BottomNavigation, HallOfFameLink, PrimaryNavigation } from "./primary-navigation";

type AppHeaderProps = {
  /** Mobile header only: round avatar on the right, linking to the manager's profile. */
  avatarUrl?: string | null;
  username?: string;
  profileHref?: string;
  /** Next kickoff and team freeze time; the countdown is hidden without an upcoming match. */
  nextMatch?: NextMatchTiming | null;
};

/**
 * Top menu (1392 x 102 at 16,24 in the 1440px Figma frames), shared by the app shell and the Hall of Fame.
 * Below 1100px the desktop menu is hidden and the mobile chrome takes over (Figma "Responsiveness"): a blue header with the logo and
 * the avatar, and a fixed bottom bar. Both are always rendered so the server markup is the same on every device; CSS picks one.
 */
export function AppHeader({ avatarUrl, username, profileHref, nextMatch }: AppHeaderProps = {}) {
  return (
    <>
      <div className="ms-top">
        <header className="ms-header">
          <svg className="ms-header-art" viewBox="0 0 1392 102" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2">
            {[206, 718, 1242].map((x) => (
              <g key={x}>
                <line x1={x} y1="0" x2={x} y2="102" />
                <circle cx={x} cy="51" r="118" strokeOpacity="0.55" />
              </g>
            ))}
          </svg>
          <Link href="/mon-equipe" className="ms-logo">MarketFoot</Link>
          <PrimaryNavigation />
          {nextMatch && <Countdown {...nextMatch} />}
          <HallOfFameLink />
        </header>
      </div>
      <header className="mh">
        <Link href="/mon-equipe" className="mh-logo">MarketFoot</Link>
        {nextMatch && <Countdown {...nextMatch} compact />}
        {profileHref && (
          <Link href={profileHref} className="mh-avatar" aria-label={username ? `Mon profil (${username})` : "Mon profil"}>
            {avatarUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={avatarUrl} alt="" /> : <span aria-hidden="true">{(username ?? "?").slice(0, 1).toUpperCase()}</span>}
          </Link>
        )}
      </header>
      <BottomNavigation />
    </>
  );
}
