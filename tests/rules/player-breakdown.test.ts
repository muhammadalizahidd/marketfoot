import assert from "node:assert/strict";
import test from "node:test";

import { calculateInitialBudget, calculatePlayerMatchEffect, explainPlayerMatchEffect, minuteBand, teamResultOf } from "../../src/rules";

const base = { started: true, minutesPlayed: 90, goals: 0, assists: 0, ownGoals: 0, yellowCards: 0, redCards: 0, penaltiesScored: 0, penaltiesMissed: 0, penaltiesSaved: 0, saves: 0 };

test("itemised breakdown always adds up to the match effect", () => {
  const cases = [
    { position: "FW" as const, input: { ...base, goals: 1, assists: 1, yellowCards: 1, goalsConceded: 0 } },
    { position: "GK" as const, input: { ...base, saves: 9, goalsConceded: 3, redCards: 1 } },
    { position: "MF" as const, input: { ...base, started: false, minutesPlayed: 25, goals: 3, penaltiesScored: 1, penaltiesMissed: 1, ownGoals: 1, goalsConceded: 1 } },
    { position: "DF" as const, input: { ...base, minutesPlayed: 70, goalsConceded: 0 } },
    { position: "DF" as const, input: { ...base, minutesPlayed: 0, started: false } },
  ];
  for (const { position, input } of cases) {
    const team = teamResultOf(false, 2, 1);
    const explained = explainPlayerMatchEffect(position, input, team);
    assert.equal(explained.total, calculatePlayerMatchEffect(position, input, team));
    assert.equal(explained.lines.reduce((sum, line) => sum + line.amount, 0), explained.total);
    assert.ok(explained.lines.every((line) => Number.isInteger(line.amount)), "every line is a whole euro");
  }
});

// The client's own example (29 Nov): O. Dembélé starts, plays 62', scores, PSG win 1–0 at home.
test("golden example: 80 000×0.7 + 150 000×1.3 + 80 000×0.7 + 20 000×0.7 = 321 000 €", () => {
  const explained = explainPlayerMatchEffect("FW", { ...base, minutesPlayed: 62, goals: 1, goalsConceded: 0 }, teamResultOf(true, 1, 0));
  const byKey = Object.fromEntries(explained.lines.map((line) => [line.key, line.amount]));
  assert.deepEqual(byKey, { team: 56_000, role: 56_000, "clean-sheet": 14_000, goals: 195_000 });
  assert.equal(explained.total, 321_000);
});

test("minute bands: 0–9 → first band, 90 and extra time → ×1", () => {
  assert.equal(minuteBand(0), 0); assert.equal(minuteBand(9), 0); assert.equal(minuteBand(10), 1);
  assert.equal(minuteBand(62), 6); assert.equal(minuteBand(89), 8); assert.equal(minuteBand(90), 9); assert.equal(minuteBand(120), 9);
});

test("a full match is not weighted", () => {
  const explained = explainPlayerMatchEffect("DF", { ...base, goals: 1, goalsConceded: 0 }, teamResultOf(false, 1, 0));
  assert.equal(explained.total, 130_000 + 80_000 + 100_000 + 210_000);
});

test("3-goal and 8-save bonuses are added once and not weighted", () => {
  const hatTrick = explainPlayerMatchEffect("MF", { ...base, minutesPlayed: 30, goals: 3, goalsConceded: 2 });
  assert.equal(hatTrick.lines.find((line) => line.key === "hat-trick")?.amount, 100_000);
  const keeper = explainPlayerMatchEffect("GK", { ...base, saves: 8, goalsConceded: 1 });
  assert.equal(keeper.lines.find((line) => line.key === "eight-saves")?.amount, 100_000);
  assert.equal(keeper.lines.find((line) => line.key === "saves")?.amount, 8 * 15_000);
  assert.equal(explainPlayerMatchEffect("GK", { ...base, saves: 7, goalsConceded: 1 }).lines.some((line) => line.key === "eight-saves"), false);
});

test("a player who did not play gets nothing (no team result, no clean sheet)", () => {
  const explained = explainPlayerMatchEffect("DF", { ...base, minutesPlayed: 0, started: false, goalsConceded: 0 }, teamResultOf(true, 3, 0));
  assert.equal(explained.total, 0);
  assert.equal(explained.lines.length, 0);
});

test("there is no 'substituted' line any more", () => {
  const explained = explainPlayerMatchEffect("MF", { ...base, minutesPlayed: 60, substitutionsOut: 1, goalsConceded: 1 });
  assert.equal(explained.lines.some((line) => line.key === "substituted"), false);
});

test("starting budget is the flat Barèmes amount", () => {
  assert.equal(calculateInitialBudget(5_000_000, 0), 100_000_000);
  assert.equal(calculateInitialBudget(9_000_000, 12), 100_000_000);
});

test("team result follows home/away barème", () => {
  assert.equal(teamResultOf(true, 2, 0), "home_win");
  assert.equal(teamResultOf(false, 0, 0), "away_draw");
  assert.equal(teamResultOf(false, 0, 3), "away_loss");
});
