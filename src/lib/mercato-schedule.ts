import { parisToIso, toDateInput, toTimeInput } from "@/lib/admin/format";
import type { RulesSettings } from "@/rules/settings";

export type ScheduleKey = "mercatoOpen" | "mercatoClose" | "thaw";
export type MercatoWindow = { opensAt: string; closesAt: string; thawAt: string };

/** Europe/Paris date (YYYY-MM-DD) of the first given weekday strictly after `after` (0 = Sunday). */
export function nextWeekday(after: string | Date, weekday: number): string {
  const base = new Date(`${toDateInput(after)}T12:00:00Z`);
  const delta = ((weekday - base.getUTCDay() + 7) % 7) || 7;
  return new Date(base.getTime() + delta * 86_400_000).toISOString().slice(0, 10);
}

/** Paris date + time of one planned step: the next schedule weekday after the previous matchday's last kickoff. */
export function defaultSlot(previousLastKickoff: string, schedule: RulesSettings["schedule"], key: ScheduleKey): { date: string; time: string } {
  return { date: nextWeekday(previousLastKickoff, schedule[key].day), time: schedule[key].time };
}

/**
 * The Mercato window planned before a matchday (client, 11 Dec: opens Monday 20:00, closes Tuesday 20:00, direct transfers
 * after that), as instants. Stored times win; missing ones follow the default schedule counted from the previous matchday's
 * last kickoff. A closing at or before the opening falls back to opening + 24 h (PRD §9.1), and direct transfers never open
 * before the closing.
 */
export function plannedWindow(stored: { mercato_opens_at: string | null; mercato_closes_at: string | null; thaw_at: string | null }, previousLastKickoff: string | null, schedule: RulesSettings["schedule"]): MercatoWindow | null {
  const slot = (key: ScheduleKey) => { if (!previousLastKickoff) return null; const s = defaultSlot(previousLastKickoff, schedule, key); return parisToIso(s.date, s.time); };
  const opensAt = stored.mercato_opens_at ?? slot("mercatoOpen");
  if (!opensAt) return null;
  let closesAt = stored.mercato_closes_at ?? slot("mercatoClose") ?? new Date(new Date(opensAt).getTime() + 86_400_000).toISOString();
  if (new Date(closesAt) <= new Date(opensAt)) closesAt = new Date(new Date(opensAt).getTime() + 86_400_000).toISOString();
  let thawAt = stored.thaw_at ?? slot("thaw") ?? closesAt;
  if (new Date(thawAt) < new Date(closesAt)) thawAt = closesAt;
  return { opensAt, closesAt, thawAt };
}

/** "lundi 15/12 à 20:00" (Europe/Paris), for gamer-facing messages. */
export function formatParisMoment(iso: string): string {
  const weekday = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long" }).format(new Date(iso));
  const [, m, d] = toDateInput(iso).split("-");
  return `${weekday} ${d}/${m} à ${toTimeInput(iso)}`;
}
