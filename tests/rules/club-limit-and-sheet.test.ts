import assert from "node:assert/strict";
import test from "node:test";

import { validateReplacementClubLimit } from "../../src/rules";
import { sheetIssues, type SheetIssueRow } from "../../src/features/admin/sheet-issues";

// Client, 6 Dec 2026: a squad holds 6 PSG players after real-life summer transfers (4 + Doué + Akliouche).
const squadWith = (psg: number, others: string[]) => [...Array.from({ length: psg }, () => ({ clubId: "PSG" })), ...others.map((clubId) => ({ clubId }))];

test("club limit: with 6 PSG players the squad can still trade other clubs", () => {
  // sells a Lens player, buys a Monaco player: PSG stays at 6 but is not the bought club
  assert.equal(validateReplacementClubLimit(squadWith(6, ["MON"]), "MON").ok, true);
});
test("club limit: with 6 PSG players, selling one PSG player for another PSG player is refused", () => {
  assert.equal(validateReplacementClubLimit(squadWith(6, []), "PSG").ok, false);
});
test("club limit: a PSG player can only come in once the squad is back to 3 (sell 3 first)", () => {
  assert.equal(validateReplacementClubLimit(squadWith(4, []), "PSG").ok, true, "3 left + the new one = 4");
  assert.equal(validateReplacementClubLimit(squadWith(5, []), "PSG").ok, false, "4 left + the new one = 5");
});

const row = (clubId: string, patch: Partial<SheetIssueRow> = {}): SheetIssueRow => ({ clubId, position: "MF", started: true, minutes: 90, goals: 0, assists: 0, ownGoals: 0, penaltiesScored: 0, yellowCards: 0, redCards: 0, saves: 0, ...patch });
const team = (clubId: string, patches: Partial<SheetIssueRow>[] = []) => [row(clubId, { position: "GK" }), ...Array.from({ length: 10 }, (_, i) => row(clubId, patches[i] ?? {}))];
const match = { homeClubId: "H", awayClubId: "A", homeScore: 2, awayScore: 1, homeName: "Lens", awayName: "Lille" };

test("Erreur: a correct sheet has no issue", () => {
  assert.deepEqual(sheetIssues(match, [...team("H", [{ goals: 2, assists: 1 }]), ...team("A", [{ goals: 1 }])]), []);
});
test("Erreur: catches the usual slips (goals, starters, goalkeeper, assists, 0 minute, forgotten team)", () => {
  assert.match(sheetIssues(match, [...team("H", [{ goals: 1 }]), ...team("A", [{ goals: 1 }])]).join(" "), /Lens : 1 but saisi pour un score de 2/);
  assert.match(sheetIssues(match, [...team("H", [{ goals: 2 }]).slice(0, 10), ...team("A", [{ goals: 1 }])]).join(" "), /Lens : 10 titulaires au lieu de 11/);
  assert.match(sheetIssues(match, [...team("H", [{ goals: 2 }]).slice(1), row("H"), ...team("A", [{ goals: 1 }])]).join(" "), /Lens : aucun gardien titulaire/);
  assert.match(sheetIssues(match, [...team("H", [{ goals: 2, assists: 3 }]), ...team("A", [{ goals: 1 }])]).join(" "), /Lens : 3 passes décisives pour 2 buts/);
  assert.match(sheetIssues(match, [...team("H", [{ goals: 2 }]), ...team("A", [{ goals: 1 }]), row("A", { started: false, minutes: 0, yellowCards: 1 })]).join(" "), /Lille : 1 joueur avec une action mais 0 minute/);
  assert.match(sheetIssues(match, team("H", [{ goals: 2 }])).join(" "), /Lille : aucun joueur saisi/);
});
test("Erreur: an own goal counts for the opponent", () => {
  assert.deepEqual(sheetIssues(match, [...team("H", [{ goals: 1 }]), ...team("A", [{ goals: 1, ownGoals: 1 }])]), []);
});
test("Erreur: a successful penalty is a goal on top of open-play goals", () => {
  assert.deepEqual(sheetIssues(match, [...team("H", [{ goals: 1, penaltiesScored: 1 }]), ...team("A", [{ goals: 1 }])]), []);
});
