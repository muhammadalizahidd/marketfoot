/**
 * "Erreur" on the Saisie screen (client, 6 Dec 2026): a slip in a saved match sheet, from inattention or something
 * forgotten. Pure function so the list screen and the sheet page agree, and so it can be tested.
 */
export type SheetIssueRow = {
  clubId: string; position: "GK" | "DF" | "MF" | "FW"; started: boolean; minutes: number;
  goals: number; assists: number; ownGoals: number; penaltiesScored: number; yellowCards: number; redCards: number; saves: number;
};
export type SheetIssueMatch = { homeClubId: string; awayClubId: string; homeScore: number; awayScore: number; homeName: string; awayName: string };

const STARTERS = 11;

export function sheetIssues(match: SheetIssueMatch, rows: SheetIssueRow[]): string[] {
  const issues: string[] = [];
  const sides = [
    { clubId: match.homeClubId, name: match.homeName, score: match.homeScore, opponent: match.awayClubId },
    { clubId: match.awayClubId, name: match.awayName, score: match.awayScore, opponent: match.homeClubId },
  ];
  for (const side of sides) {
    const team = rows.filter((row) => row.clubId === side.clubId);
    if (!team.length) { issues.push(`${side.name} : aucun joueur saisi.`); continue; }
    const scored = team.reduce((sum, row) => sum + row.goals, 0) + rows.filter((row) => row.clubId === side.opponent).reduce((sum, row) => sum + row.ownGoals, 0);
    if (scored !== side.score) issues.push(`${side.name} : ${scored} but${scored > 1 ? "s" : ""} saisi${scored > 1 ? "s" : ""} pour un score de ${side.score}.`);
    const starters = team.filter((row) => row.started);
    if (starters.length !== STARTERS) issues.push(`${side.name} : ${starters.length} titulaire${starters.length > 1 ? "s" : ""} au lieu de ${STARTERS}.`);
    if (!starters.some((row) => row.position === "GK")) issues.push(`${side.name} : aucun gardien titulaire.`);
    const assists = team.reduce((sum, row) => sum + row.assists, 0);
    if (assists > side.score) issues.push(`${side.name} : ${assists} passes décisives pour ${side.score} but${side.score > 1 ? "s" : ""}.`);
    const penalties = team.reduce((sum, row) => sum + row.penaltiesScored, 0);
    if (penalties > team.reduce((sum, row) => sum + row.goals, 0)) issues.push(`${side.name} : plus de pénaltys réussis que de buts.`);
    const idle = team.filter((row) => row.minutes === 0 && (row.goals || row.assists || row.ownGoals || row.yellowCards || row.redCards || row.saves)).length;
    if (idle) issues.push(`${side.name} : ${idle} joueur${idle > 1 ? "s" : ""} avec une action mais 0 minute.`);
    const unplayedStarters = starters.filter((row) => row.minutes === 0).length;
    if (unplayedStarters) issues.push(`${side.name} : ${unplayedStarters} titulaire${unplayedStarters > 1 ? "s" : ""} sans minutes.`);
  }
  return issues;
}
