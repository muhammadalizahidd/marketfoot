"use client";
import { useEffect, useRef, useState } from "react";

/** One MarketFoot value change caused by managers buying or selling (never by match primes). `ownedDelta` = the part gained or lost by this gamer since he bought him. */
export type ValueChange = { at: string; delta: number; ownedDelta: number };
export type MarketPeriod = "mercato" | "date";

const STORAGE_KEY = "mf.marketPeriod";

/**
 * Period of the "Marché" view, shared by Composition, Capitaine, Bonus, Transfert and Pronostics (client, 15 Dec),
 * so the same player shows the same figure on every tab. The choice is kept for the browser tab.
 */
export function useMarketPeriod(lastMercatoAt: string | null) {
  const [period, setPeriodState] = useState<MarketPeriod>("mercato");
  const [date, setDateState] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as { period?: MarketPeriod; date?: string } | null;
      if (saved?.period === "date" || saved?.period === "mercato") setPeriodState(saved.period);
      if (typeof saved?.date === "string") setDateState(saved.date);
    } catch { /* storage unavailable or corrupt: keep the defaults */ }
  }, []);
  const save = (next: { period: MarketPeriod; date: string }) => { try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private mode */ } };
  const setPeriod = (next: MarketPeriod) => { setPeriodState(next); save({ period: next, date }); };
  const setDate = (next: string) => { setDateState(next); save({ period, date: next }); };

  // How much the market moved the player's value over the period. Primes move the value too since 16 Dec, but they are not
  // the market. No period (no Mercato yet, no date picked) falls back to the changes since the purchase.
  const marketChange = (member: { valueHistory?: ValueChange[] }) => {
    const since = period === "date" ? (date ? new Date(`${date}T00:00:00`).getTime() : null) : (lastMercatoAt ? Date.parse(lastMercatoAt) : null);
    const sinceBought = since === null || Number.isNaN(since);
    return (member.valueHistory ?? []).reduce((sum, h) => sum + (sinceBought ? h.ownedDelta : Date.parse(h.at) > since ? h.delta : 0), 0);
  };
  return { period, setPeriod, date, setDate, marketChange };
}

/** Clickable selector to the right of Valeur / Marché / Effectif, on the same line so the pitch never moves (client, 28 Nov). */
export function MarketPeriodPicker({ state }: { state: ReturnType<typeof useMarketPeriod> }) {
  const dateRef = useRef<HTMLInputElement>(null);
  const { period, setPeriod, date, setDate } = state;
  return (
    <div className="tm-spec" role="radiogroup" aria-label="Période du marché">
      <button type="button" role="radio" aria-checked={period === "mercato"} className={`tm-spec-opt${period === "mercato" ? " is-active" : ""}`} onClick={() => setPeriod("mercato")}>Depuis le dernier mercato</button>
      <button type="button" role="radio" aria-checked={period === "date"} className={`tm-spec-opt tm-spec-opt--date${period === "date" ? " is-active" : ""}`}
        onClick={() => { setPeriod("date"); requestAnimationFrame(() => { const input = dateRef.current; if (!input) return; input.focus(); try { input.showPicker?.(); } catch { /* picker needs a user gesture in some browsers */ } }); }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
        Depuis le
      </button>
      {period === "date" && <input ref={dateRef} className="tm-spec-date" type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} aria-label="Depuis le" />}
    </div>
  );
}
