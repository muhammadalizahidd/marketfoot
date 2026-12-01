import Link from "next/link";

export type TeamTabId = "composition" | "capitaine" | "transfert" | "pronostics" | "bonus";

const icon = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** `short` is the label of the mobile header tile; `mobileOnly` tabs are hidden on desktop (Bonus is the right-hand panel there). */
const tabs: { id: TeamTabId; label: string; short: string; href: string; icon: React.ReactNode; mobileOnly?: boolean }[] = [
  { id: "composition", label: "Composition", short: "Compo", href: "/mon-equipe?tab=composition", icon: <svg {...icon}><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M12 5v14" /><circle cx="12" cy="12" r="2.5" /><path d="M2 9.5h3v5H2M22 9.5h-3v5h3" /></svg> },
  { id: "capitaine", label: "Capitaine", short: "Capitaine", href: "/mon-equipe?tab=capitaine", icon: <svg {...icon}><circle cx="12" cy="12" r="9" /><path d="M14.8 9.2a3.5 3.5 0 1 0 0 5.6" /></svg> },
  { id: "transfert", label: "Transfert", short: "Transfert", href: "/transferts", icon: <svg {...icon}><path d="M4 8h14" /><path d="m14 4 4 4-4 4" /><path d="M20 16H6" /><path d="m10 12-4 4 4 4" /></svg> },
  { id: "pronostics", label: "Pronostics", short: "Pronos", href: "/pronostics", icon: <svg {...icon}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14" /><path d="M7 10h1M7 14h1M16 10h1M16 14h1" /></svg> },
  { id: "bonus", label: "Bonus", short: "Bonus", href: "/mon-equipe?tab=bonus", mobileOnly: true, icon: <svg {...icon}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></svg> },
];

/** Team workspace tab bar shared by Composition, Captain, Transfers and Predictions (Figma "Navigation Team Page"). On mobile it becomes the five header tiles. */
export function TeamTabs({ active }: { active: TeamTabId }) {
  return (
    <nav className="tm-tabs" aria-label="Mon équipe">
      {tabs.map((tab) => (
        <Link key={tab.id} href={tab.href} className={[tab.id === active && "is-active", tab.mobileOnly && "tm-tab--mobile"].filter(Boolean).join(" ") || undefined} aria-current={tab.id === active ? "page" : undefined}>
          {tab.icon}
          <span className="tm-tab-label">{tab.label}</span>
          <span className="tm-tab-short" aria-hidden="true">{tab.short}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Mobile only: the dimmed area above a team bottom sheet; tapping it closes the sheet (back to the composition). */
export function SheetBackdrop() {
  return <Link href="/mon-equipe" className="tm-sheet-backdrop" aria-label="Fermer le panneau" scroll={false} />;
}
