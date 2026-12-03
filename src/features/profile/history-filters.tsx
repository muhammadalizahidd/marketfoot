"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Option = [string, string];

/**
 * Filter bar of the transaction history (B7), styled like the Classements dropdowns (.rk-season pills, blue chevron).
 * Each select applies on change (sets or drops its query param), so there is no submit button.
 */
export function HistoryFilters({ types, days, periods, type, day, period }: { types: Option[]; days: Option[]; periods: Option[]; type: string; day: string; period: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    const query = next.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };
  const select = (key: string, label: string, all: string, value: string, options: Option[]) => (
    <select className="rk-season" aria-label={label} value={value} onChange={(event) => go(key, event.target.value)}>
      <option value="">{all}</option>
      {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  );
  return (
    <div className="hist-filters" role="group" aria-label="Filtrer l’historique">
      {select("type", "Opération", "Toutes les opérations", type, types)}
      {select("day", "Journée", "Toutes les journées", day, days)}
      {select("period", "Période", "Toute la saison", period, periods)}
      {type || day || period ? <Link href={pathname} className="hist-reset">Réinitialiser</Link> : null}
    </div>
  );
}
