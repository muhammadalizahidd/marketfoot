"use client";

import { useRouter } from "next/navigation";

/** Mobile Amis period dropdown (Figma "Manager form - Amis"): same pill as the season selector; each option navigates to its precomputed URL. */
export function PeriodSelect({ value, options }: { value: string; options: { id: string; label: string; href: string }[] }) {
  const router = useRouter();
  const current = options.find((option) => option.id === value) ?? options[0];
  return (
    <label className="gp-season gp-season-pick gp-fperiod">
      <span>{current?.label}</span>
      <svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg>
      <select aria-label="Période" value={current?.id ?? ""} onChange={(event) => { const next = options.find((option) => option.id === event.target.value); if (next) router.push(next.href); }}>
        {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
  );
}
