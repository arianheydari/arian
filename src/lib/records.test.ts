import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreRows } from "./records";
import type { Exercise } from "./types";

/* scoreRows takes PostgREST rows with the session embedded. Only the fields it
   actually reads are filled in here. */
const exercise = { id: "e1", measure: "reps", bodyweightFactor: 1 } as Exercise;

const row = (id: string, order: number, addedKg: number, iso: string) =>
  ({
    id,
    session_id: "s" + order,
    exercise_id: "e1",
    order,
    reps: 5,
    seconds: null,
    added_kg: addedKg,
    rpe: null,
    is_warmup: false,
    note: "",
    sessions: {
      id: "s" + order,
      program_id: "p1",
      cycle_number: 1,
      slot_order: order,
      slot_label_snap: "Pull",
      date: iso,
      bodyweight_kg: 80,
      note: "",
      status: "done",
      finished_at: null,
    },
  }) as never;

const flags = (rows: unknown[]) =>
  (scoreRows(rows as never[], [exercise]).get("e1") ?? []).map((s) => s.isPr);

test("the first working set of an exercise is a record", () => {
  assert.deepEqual(flags([row("a", 1, 0, "2026-06-01")]), [true]);
});

test("a record only ever climbs", () => {
  const rows = [
    row("a", 1, 20, "2026-06-01"),
    row("b", 2, 10, "2026-06-02"),
    row("c", 3, 30, "2026-06-03"),
  ];
  assert.deepEqual(flags(rows), [true, false, true]);
});

test("an equal score does not re-set the bar", () => {
  const rows = [row("a", 1, 20, "2026-06-01"), row("b", 2, 20, "2026-06-02")];
  assert.deepEqual(flags(rows), [true, false]);
});
