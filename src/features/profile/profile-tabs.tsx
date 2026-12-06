import Link from "next/link";

import { SeasonSelect } from "./season-select";

export type ProfileTab = "performance" | "palmares" | "amis";

/**
 * Navigation "My Page": Performances / Palmarès / Amis (friend count badge) + season selector.
 * `seasons`: the seasons this manager has data for (the shown one always included); omitted on Palmarès, which spans all seasons.
 * The owner also gets a link to the transaction history (/historique).
 */
export function ProfileTabs({ active, basePath, friends, seasons, seasonId, owner }: { active: ProfileTab; basePath: string; friends?: number; seasons?: { id: string; name: string }[]; seasonId?: string; owner: boolean }) {
  const tabs: [ProfileTab, string][] = [["performance", "Performances"], ["palmares", "Palmarès"], ...(owner ? ([["amis", "Amis"]] as [ProfileTab, string][]) : [])];
  const seasonParam = seasons?.length && seasonId && seasonId !== seasons[0].id ? `&season=${seasonId}` : "";
  return (
    <div className="gp-top">
      <nav className="gp-tabs" aria-label="Profil" style={{ width: owner ? 652 : 436 }}>
        {tabs.map(([id, label]) => (
          <Link key={id} href={`${basePath}?tab=${id}${id === "palmares" ? "" : seasonParam}`} className={active === id ? "is-active" : undefined} aria-current={active === id ? "page" : undefined}>
            {label}{id === "amis" && friends !== undefined && <i>{friends}</i>}
          </Link>
        ))}
      </nav>
      {(owner || Boolean(seasons?.length)) && (
        <div className="gp-top-side">
          {owner && (
            <Link href="/historique" className="gp-season gp-history-link" title="Historique financier" aria-label="Historique financier">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></svg>
              <span className="gp-history-text">Historique financier</span>
            </Link>
          )}
          {seasons?.length ? <SeasonSelect value={seasonId ?? seasons[0].id} seasons={seasons} /> : null}
        </div>
      )}
    </div>
  );
}
