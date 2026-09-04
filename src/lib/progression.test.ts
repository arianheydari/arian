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

test("a range that reads backwards is a typo, not a target", () => {
  assert.equal(
    nextTarget(hist(["a", 20, 6]), { ...pullup, targetLow: 8, targetHigh: 5 }),
    null,
  );
});

test("two sessions on one day are ordered by the loop, not by the clock", () => {
  /* Both land on local midnight of the same date, so the timestamp cannot
     separate them. Slot 3 is the later session, and it is the one the target
     must be built from. */
  const sameDay = [
    {
      set: { id: "a", sessionId: "a", addedKg: 20, reps: 8, seconds: null, order: 1 },
      session: { id: "a", date: new Date(2026, 5, 1), cycleNumber: 1, slotOrder: 1 },
      exercise: pullup,
      score: 0,
      isPr: false,
    },
    {
      set: { id: "b", sessionId: "b", addedKg: 25, reps: 5, seconds: null, order: 1 },
      session: { id: "b", date: new Date(2026, 5, 1), cycleNumber: 1, slotOrder: 3 },
      exercise: pullup,
      score: 0,
      isPr: false,
    },
  ] as never as ScoredSet[];

  // From the slot 3 session: 5 reps at 25 kg, so one rep more at the same load.
  assert.deepEqual(nextTarget(sameDay, pullup), { addedKg: 25, effort: 6 });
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

test("the earned weight is a weight, not a float with a tail on it", () => {
  const odd = { ...pullup, incrementKg: 0.1 } as Exercise;
  const got = nextTarget(hist(["a", 0.2, 8], ["b", 0.2, 8]), odd);
  assert.deepEqual(got, { addedKg: 0.3, effort: 5 });
});

test("effort is read from the field the exercise measures, not the one that is filled", () => {
  /* A reps lift whose rows still carry a seconds value — a restored backup,
     or an exercise re-measured after the fact. Reading seconds here would see
     30 against a top of 8 and hand out a weight jump that was never earned. */
  const strays = [
    {
      set: { id: "a", sessionId: "a", addedKg: 20, reps: 6, seconds: 30, order: 1 },
      session: { id: "a", date: new Date(2026, 5, 1), cycleNumber: 1, slotOrder: 1 },
      exercise: pullup,
      score: 0,
      isPr: false,
    },
  ] as never as ScoredSet[];

  assert.deepEqual(nextTarget(strays, pullup), { addedKg: 20, effort: 7 });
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
