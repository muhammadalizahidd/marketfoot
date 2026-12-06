import type { RuleResult } from "./types";
import { marketfootRulesConfig } from "./config";

export type InitialSquadPlayer = { id: string; position: "GK" | "DF" | "MF" | "FW"; clubId: string; value: number };

const requiredByPosition = marketfootRulesConfig.squad.positions;

export function validateInitialSquad(players: InitialSquadPlayer[], availableBudget: number): RuleResult<InitialSquadPlayer[]> {
  if (players.length !== marketfootRulesConfig.squad.size) return { ok: false, code: "SQUAD_SIZE", message: "Votre équipe doit contenir exactement 19 joueurs." };
  const total = players.reduce((sum, player) => sum + player.value, 0);
  if (total > availableBudget) return { ok: false, code: "BUDGET", message: "Le coût de votre équipe dépasse votre budget disponible." };
  for (const [position, required] of Object.entries(requiredByPosition) as Array<[keyof typeof requiredByPosition, number]>) {
    if (players.filter((player) => player.position === position).length !== required) return { ok: false, code: "POSITION", message: `Votre équipe doit comprendre ${required} ${position}.` };
  }
  if (Object.values(players.reduce<Record<string, number>>((counts, player) => ({ ...counts, [player.clubId]: (counts[player.clubId] ?? 0) + 1 }), {})).some((count) => count > marketfootRulesConfig.squad.maxPlayersPerClub)) return { ok: false, code: "CLUB_LIMIT", message: "Vous ne pouvez pas sélectionner plus de 4 joueurs du même club." };
  return { ok: true, value: players };
}

/**
 * Club limit on a transfer: only the BOUGHT player's club is counted, after the sale (client, 6 Dec; same rule as the
 * SQL `assert_transfer_allowed`). A squad can hold more than 4 players of a club when real-life transfers moved them
 * there (e.g. 6 PSG players after the summer window). It can still trade other clubs freely, but it cannot bring in a
 * PSG player until it is back under the limit: with 6, selling one PSG player for another PSG player still makes 6, so
 * it has to sell 3 of them before buying one.
 */
export function validateReplacementClubLimit(playersAfterReplacement: Array<{ clubId: string }>, boughtClubId: string): RuleResult<true> {
  const count = playersAfterReplacement.filter((player) => player.clubId === boughtClubId).length;
  if (count > marketfootRulesConfig.squad.maxPlayersPerClub) return { ok: false, code: "CLUB_LIMIT", message: "Ce transfert dépasserait la limite de 4 joueurs du même club." };
  return { ok: true, value: true };
}
