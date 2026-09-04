import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCountdown } from "./date";

test("formatCountdown counts down to zero", () => {
  assert.equal(formatCountdown(90), "1:30");
  assert.equal(formatCountdown(5), "0:05");
  assert.equal(formatCountdown(0), "0:00");
});

test("formatCountdown keeps counting past zero, with a sign", () => {
  assert.equal(formatCountdown(-14), "+0:14");
  assert.equal(formatCountdown(-95), "+1:35");
});
