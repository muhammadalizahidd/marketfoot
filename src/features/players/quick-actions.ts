"use server";

import { getPlayerProfile } from "@/data/repositories/player-profile-repository";

export type PlayerQuick = {
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  /** Last 5 played matchdays, most recent first: score from the player's club side and the prime earned. */
  last: { day: number; home: string; away: string; homeScore: number; awayScore: number; result: "win" | "draw" | "loss"; prime: number }[];
};

/** Quick-profile figures (PRD §20.9): goals, assists, cards and last scores. Public player data only. */
export async function getPlayerQuick(playerId: string): Promise<PlayerQuick | null> {
  const profile = await getPlayerProfile(playerId);
  if (!profile) return null;
  return {
    goals: profile.perf.goals, assists: profile.perf.assists, yellow: profile.perf.yellow, red: profile.perf.red,
    last: profile.rows.slice(0, 5).map((row) => ({ day: row.day, home: row.home, away: row.away, homeScore: row.homeScore, awayScore: row.awayScore, result: row.result, prime: row.total })),
  };
}
