"use client";

import { useEffect, useState } from "react";

import { formatRemaining } from "./countdown-format";

export type NextMatchTiming = { kickoffAt: string; freezeAt: string };

/**
 * "Prochain match dans …" / "Équipe gelée dans …" (PRD §1.3, §20.4). Ticks every minute and disappears once the
 * match has kicked off. `compact` is the mobile blue-header variant with shorter labels.
 */
export function Countdown({ kickoffAt, freezeAt, compact = false }: NextMatchTiming & { compact?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    // Align ticks on the minute so the figures change together with the clock.
    const timeout = setTimeout(() => { setNow(Date.now()); interval = setInterval(() => setNow(Date.now()), 60_000); }, 60_000 - (Date.now() % 60_000));
    return () => { clearTimeout(timeout); if (interval) clearInterval(interval); };
  }, []);

  const match = formatRemaining(new Date(kickoffAt).getTime() - now);
  if (!match) return null;
  const freeze = formatRemaining(new Date(freezeAt).getTime() - now);
  const base = compact ? "mh-countdown" : "ms-countdown";
  return (
    <div className={base} suppressHydrationWarning>
      <span suppressHydrationWarning>{compact ? "Match dans" : "Prochain match dans"} <b suppressHydrationWarning>{match}</b></span>
      <span suppressHydrationWarning>{freeze ? <>{compact ? "Gel dans" : "Équipe gelée dans"} <b suppressHydrationWarning>{freeze}</b></> : "Équipe gelée"}</span>
    </div>
  );
}
