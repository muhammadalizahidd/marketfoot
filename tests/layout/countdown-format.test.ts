import { test } from "node:test";
import assert from "node:assert/strict";

import { formatRemaining } from "../../src/components/layout/countdown-format";

const MIN = 60_000;

test("formatRemaining: days and hours", () => {
  assert.equal(formatRemaining((2 * 1440 + 4 * 60) * MIN), "2 j 04 h");
});
test("formatRemaining: hours and minutes under a day", () => {
  assert.equal(formatRemaining((4 * 60 + 12) * MIN), "04 h 12 min");
});
test("formatRemaining: minutes, rounded up", () => {
  assert.equal(formatRemaining(11 * MIN + 1), "12 min");
  assert.equal(formatRemaining(1), "1 min");
});
test("formatRemaining: null once passed", () => {
  assert.equal(formatRemaining(0), null);
  assert.equal(formatRemaining(-5), null);
  assert.equal(formatRemaining(Number.NaN), null);
});
