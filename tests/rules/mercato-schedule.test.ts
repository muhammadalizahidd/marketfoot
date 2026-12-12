import test from "node:test";
import assert from "node:assert/strict";
import { plannedWindow } from "../../src/lib/mercato-schedule";
import { defaultRulesSettings } from "../../src/rules/settings";

const schedule = defaultRulesSettings.schedule;
const none = { mercato_opens_at: null, mercato_closes_at: null, thaw_at: null };
// Client, 11 Dec: last match Sunday 21:00 (Paris) -> Mercato Monday 20:00 to Tuesday 20:00, then direct transfers.
const sundayLastMatch = "2026-12-13T20:00:00.000Z";

test("default window follows the schedule after the previous matchday's last kickoff (Europe/Paris)", () => {
  assert.equal(schedule.mode, "auto");
  assert.deepEqual(plannedWindow(none, sundayLastMatch, schedule), {
    opensAt: "2026-12-14T19:00:00.000Z",
    closesAt: "2026-12-15T19:00:00.000Z",
    thawAt: "2026-12-15T19:30:00.000Z",
  });
});

test("stored times win; a closing before the opening becomes opening + 24 h; direct transfers never open before the closing", () => {
  const w = plannedWindow({ mercato_opens_at: "2026-12-14T10:00:00.000Z", mercato_closes_at: "2026-12-14T09:00:00.000Z", thaw_at: "2026-12-14T12:00:00.000Z" }, sundayLastMatch, schedule)!;
  assert.equal(w.opensAt, "2026-12-14T10:00:00.000Z");
  assert.equal(w.closesAt, "2026-12-15T10:00:00.000Z");
  assert.equal(w.thawAt, "2026-12-15T10:00:00.000Z");
});

test("without stored times or a previous match there is no planned window", () => {
  assert.equal(plannedWindow(none, null, schedule), null);
});

test("summer time: the same wall-clock times map to UTC+2", () => {
  const w = plannedWindow(none, "2026-09-13T19:00:00.000Z", schedule)!; // Sunday 13 Sep 21:00 Paris
  assert.equal(w.opensAt, "2026-09-14T18:00:00.000Z");
  assert.equal(w.closesAt, "2026-09-15T18:00:00.000Z");
});
