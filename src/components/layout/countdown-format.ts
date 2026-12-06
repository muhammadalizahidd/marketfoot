/**
 * Remaining time for the header countdown (PRD §1.3, §20.4), rounded up to the minute:
 * "2 j 04 h" above a day, "04 h 12 min" above an hour, "12 min" below. Null once the moment has passed.
 */
export function formatRemaining(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalMinutes = Math.ceil(ms / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (days > 0) return `${days} j ${pad(hours)} h`;
  if (hours > 0) return `${pad(hours)} h ${pad(minutes)} min`;
  return `${minutes} min`;
}
