import test from "node:test";
import assert from "node:assert/strict";

import { frozenClubs, nextLockAt } from "@/rules/freeze";

const now = new Date("2026-12-13T15:30:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();
const fixtures = [
  { home_club_id: "psg", away_club_id: "pfc", kickoff_at: at(1) },
  { home_club_id: "om", away_club_id: "ol", kickoff_at: at(4) },
  { home_club_id: "losc", away_club_id: "ogcn", kickoff_at: at(-3) },
  { home_club_id: "rcl", away_club_id: "fcn", kickoff_at: at(-1), is_postponed: true },
];

test("frozenClubs: within 2 h or already played; postponed matches freeze nobody", () => {
  assert.deepEqual([...frozenClubs(fixtures, now)].sort(), ["losc", "ogcn", "pfc", "psg"]);
});

test("nextLockAt: the next club freeze or kickoff still to come", () => {
  // PSG kick-off in 1 h is the next instant (their freeze is already past); then OM/OL freeze at +2 h.
  assert.equal(nextLockAt(fixtures, now), at(1));
  assert.equal(nextLockAt(fixtures, new Date(at(1.5))), at(2));
  assert.equal(nextLockAt([], now), null);
});
