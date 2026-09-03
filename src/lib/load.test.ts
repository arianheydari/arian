import { test } from "node:test";
import assert from "node:assert/strict";
import {
  e1rm,
  formatLoadout,
  holdScore,
  platesFor,
  setScore,
  splitGain,
  totalLoad,
} from "./load";
import type { Exercise, SetEntry } from "./types";

/* A set and an exercise, shaped just enough for the functions under test. */
const set = (over: Partial<SetEntry> = {}) =>
  ({ reps: null, seconds: null, addedKg: 0, ...over }) as SetEntry;
const ex = (over: Partial<Exercise> = {}) =>
  ({ measure: "reps", bodyweightFactor: 1, ...over }) as Exercise;

test("totalLoad is body times factor, plus the plate", () => {
  assert.equal(totalLoad(80, 1.0, 20), 100);
  assert.equal(totalLoad(80, 0.65, 0), 52);
  assert.equal(totalLoad(80, 0, 15), 15);
});

test("totalLoad takes a band off the body", () => {
  assert.equal(totalLoad(80, 1.0, -15), 65);
});

test("e1rm is Epley, rounded to one decimal", () => {
  assert.equal(e1rm(90, 5), 105);
  assert.equal(e1rm(100, 5), 116.7);
  assert.equal(e1rm(110, 5), 128.3);
});

test("holdScore is load times seconds", () => {
  assert.equal(holdScore(52, 40), 2080);
});

test("setScore refuses a half-filled row", () => {
  assert.equal(setScore(set({ addedKg: 10 }), ex(), 80), null);
});

test("setScore branches on the exercise, not on which field is filled", () => {
  const stray = set({ reps: 5, seconds: 999, addedKg: 0 });
  assert.equal(setScore(stray, ex({ measure: "seconds" }), 80), holdScore(80, 999));
  assert.equal(setScore(stray, ex({ measure: "reps" }), 80), e1rm(80, 5));
});

test("a band-assisted set still scores, and scores lower than bodyweight alone", () => {
  const assisted = setScore(set({ reps: 5, addedKg: -15 }), ex(), 80);
  const bare = setScore(set({ reps: 5, addedKg: 0 }), ex(), 80);
  assert.equal(assisted, 75.8);
  assert.ok(assisted !== null && bare !== null && assisted < bare);
});

test("platesFor draws nothing for zero or a band", () => {
  assert.deepEqual(platesFor(0), []);
  assert.deepEqual(platesFor(-15), []);
});

test("platesFor is greedy, heaviest first", () => {
  assert.deepEqual(platesFor(47.5), [25, 20, 2.5]);
  assert.deepEqual(platesFor(3.75), [2.5, 1.25]);
});

test("platesFor absorbs float dust into a whole plate", () => {
  assert.deepEqual(platesFor(24.9999999995), [25]);
});

test("formatLoadout writes the loadout the way you would say it", () => {
  assert.equal(formatLoadout(0), "");
  assert.equal(formatLoadout(47.5), "25 + 20 + 2.5");
});

test("platesFor never draws more weight than was logged", () => {
  for (const kg of [1, 2, 6, 13.75, 47.5, 101]) {
    const sum = platesFor(kg).reduce((a, b) => a + b, 0);
    assert.ok(sum <= kg + 1e-9, `${kg} kg drew ${sum} kg of plates`);
  }
});

test("platesFor leaves a sub-plate remainder undrawn rather than rounding it up", () => {
  assert.deepEqual(platesFor(1), []);
  assert.deepEqual(platesFor(2), [1.25]);
});

test("splitGain separates the body half from the lifting half, and they add up", () => {
  const got = splitGain(
    { bodyweightKg: 80, addedKg: 20, reps: 5 },
    { bodyweightKg: 82.5, addedKg: 22.5, reps: 5 },
    1,
  );
  assert.deepEqual(got, { body: 2.9, real: 2.9 });
  assert.equal(
    Math.round((got!.body + got!.real) * 10) / 10,
    Math.round((e1rm(105, 5) - e1rm(100, 5)) * 10) / 10,
  );
});

test("splitGain says nothing when the body cannot be the cause", () => {
  const same = { bodyweightKg: 80, addedKg: 20, reps: 5 };
  // A machine carries no bodyweight.
  assert.equal(splitGain(same, { ...same, addedKg: 30 }, 0), null);
  // Half a kilo is water, not a change.
  assert.equal(splitGain(same, { ...same, bodyweightKg: 80.4 }, 1), null);
});

test("splitGain reads a lighter body as extra credit, not a penalty", () => {
  const got = splitGain(
    { bodyweightKg: 82, addedKg: 20, reps: 5 },
    { bodyweightKg: 80, addedKg: 25, reps: 5 },
    1,
  );
  assert.ok(got !== null);
  assert.ok(got.body < 0);
  assert.ok(got.real > 0);
});
