"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * "Championnat <season>" selector of the manager form (Navigation My Page). Closed, it looks exactly like the former label (.gp-season);
 * a transparent native <select> covers it, so the open list is the platform menu (same as the Standings season dropdown).
 * Picking a season sets ?season=<id> and drops the matchday-specific params of the previous season.
 */
export function SeasonSelect({ value, seasons }: { value: string; seasons: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = seasons.find((season) => season.id === value) ?? seasons[0];
  const go = (season: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("season", season);
    for (const key of ["day", "open", "page"]) next.delete(key);
    router.push(`${pathname}?${next}`);
  };
  return (
    <label className="gp-season gp-season-pick">
      <span>Championnat {current?.name}</span>
      <svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg>
      <select aria-label="Championnat" value={current?.id ?? ""} onChange={(event) => go(event.target.value)} disabled={seasons.length < 2}>
        {seasons.map((season) => <option key={season.id} value={season.id}>Championnat {season.name}</option>)}
      </select>
    </label>
  );
}
