import { getRulesSettings } from "./settings";

/** Source §3.2: a team freezes two hours before its kickoff. */
export function getTeamFreezeTime(kickoff: Date): Date {
  return new Date(kickoff.getTime() - getRulesSettings().freeze.hoursBeforeKickoff * 60 * 60 * 1000);
}

export function isTeamFrozen(kickoff: Date, now: Date): boolean { return now >= getTeamFreezeTime(kickoff); }

export type FreezeFixture = { home_club_id: string; away_club_id: string; kickoff_at: string; is_postponed?: boolean | null };

/**
 * Clubs frozen right now in a matchday (client, 13 Dec): a club freezes at its kickoff minus the offset and stays frozen
 * after its match. A postponed match freezes nobody. Mirrors SQL public.club_frozen.
 */
export function frozenClubs(fixtures: readonly FreezeFixture[], now: Date): Set<string> {
  return new Set(fixtures.filter((m) => !m.is_postponed && isTeamFrozen(new Date(m.kickoff_at), now)).flatMap((m) => [m.home_club_id, m.away_club_id]));
}

/** The next instant something locks in the matchday (a club freeze or a kickoff), so open pages can refresh then. */
export function nextLockAt(fixtures: readonly FreezeFixture[], now: Date): string | null {
  const instants = fixtures
    .filter((m) => !m.is_postponed)
    .flatMap((m) => [getTeamFreezeTime(new Date(m.kickoff_at)).getTime(), new Date(m.kickoff_at).getTime()])
    .filter((t) => t > now.getTime());
  return instants.length ? new Date(Math.min(...instants)).toISOString() : null;
}
