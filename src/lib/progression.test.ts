import { test } from "node:test";
import assert from "node:assert/strict";
import { nextTarget } from "./progression";
import type { ScoredSet } from "./records";
import type { Exercise } from "./types";

const pullup = {
  id: "e1",
  measure: "reps",
  bodyweightFactor: 1,
  targetLow: 5,
  targetHigh: 8,
  incrementKg: 2.5,
} as Exercise;

/* Oldest first, which is the order records.ts hands them over in. */
const hist = (...sets: Array<[string, number, number]>): ScoredSet[] =>
  sets.map(([sessionId, addedKg, reps], i) => ({
    set: { id: "s" + i, sessionId, addedKg, reps, seconds: null, order: 1 },
    session: { id: sessionId, date: new Date(2026, 5, i + 1) },
    exercise: pullup,
    score: 0,
    isPr: false,
  })) as never as ScoredSet[];

test("no range configured means no target", () => {
  assert.equal(nextTarget(hist(["a", 20, 8]), { ...pullup, targetHigh: null }), null);
});

test("no history means no target", () => {
  assert.equal(nextTarget([], pullup), null);
});

test("below the top of the range, ask for one more rep", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 6]), pullup), { addedKg: 20, effort: 7 });
});

test("first time at the top, ask for the top again at the same weight", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 6], ["b", 20, 8]), pullup), {
    addedKg: 20,
    effort: 8,
  });
});

test("twice at the top at the same weight earns the increment", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 8], ["b", 20, 8]), pullup), {
    addedKg: 22.5,
    effort: 5,
  });
});

test("the weight jump cannot fire twice in a row", () => {
  // Top of range at 20, then again at the new 22.5 -- the weights differ, so
  // this is one clean session at the new load, not a second earned jump.
  assert.deepEqual(nextTarget(hist(["a", 20, 8], ["b", 22.5, 8]), pullup), {
    addedKg: 22.5,
    effort: 8,
  });
});

test("a lighter band is progress, exactly like a heavier plate", () => {
  assert.deepEqual(nextTarget(hist(["a", -20, 8], ["b", -20, 8]), pullup), {
    addedKg: -17.5,
    effort: 5,
  });
});

test("a target may cross zero, because the band and the belt are one line", () => {
  assert.deepEqual(nextTarget(hist(["a", -1.25, 8], ["b", -1.25, 8]), pullup), {
    addedKg: 1.25,
    effort: 5,
  });
});

test("dropped reps are not punished with a repeat demand", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 8], ["b", 20, 5]), pullup), {
    addedKg: 20,
    effort: 6,
  });
});

test("holds step by five seconds, not by one", () => {
  const hold = { ...pullup, measure: "seconds", targetLow: 20, targetHigh: 45 } as Exercise;
  const held = [
    {
      set: { id: "x", sessionId: "a", addedKg: 0, reps: null, seconds: 30, order: 1 },
      session: { id: "a", date: new Date(2026, 5, 1) },
      exercise: hold,
      score: 0,
      isPr: false,
    },
  ] as never as ScoredSet[];
  assert.deepEqual(nextTarget(held, hold), { addedKg: 0, effort: 35 });
});
