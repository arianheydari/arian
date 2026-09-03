import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, consistency, cyclesCompleted, nextUp, positionForSlot, workSlots } from "./cycle";
import { DEFAULT_SLOTS } from "./types";
import type { Session, Slot } from "./types";

/* DEFAULT_SLOTS: work at order 1, 3, 4; rest at 2 and 5. */
const done = (cycleNumber: number, slotOrder: number, iso: string) =>
  ({ cycleNumber, slotOrder, date: new Date(iso), status: "done" }) as Session;

test("workSlots drops the rest days and sorts by order", () => {
  const jumbled: Slot[] = [
    { order: 3, label: "c", kind: "work", category: "push" },
    { order: 1, label: "a", kind: "work", category: "pull" },
    { order: 2, label: "b", kind: "rest", category: null },
  ];
  assert.deepEqual(
    workSlots(jumbled).map((s) => s.order),
    [1, 3],
  );
});

test("advance from nothing starts at cycle 1, slot 1", () => {
  assert.deepEqual(advance(DEFAULT_SLOTS, null), { cycleNumber: 1, slotOrder: 1 });
});

test("advance past the last work slot wraps to the next cycle", () => {
  assert.deepEqual(advance(DEFAULT_SLOTS, { cycleNumber: 1, slotOrder: 4 }), {
    cycleNumber: 2,
    slotOrder: 1,
  });
});

test("the loop ignores the calendar: day 1 of cycle 2 lands on any weekday", () => {
  const tuesday = nextUp(DEFAULT_SLOTS, [done(1, 4, "2026-06-02")]);
  const saturday = nextUp(DEFAULT_SLOTS, [done(1, 4, "2026-06-06")]);
  assert.equal(tuesday?.cycleNumber, 2);
  assert.equal(tuesday?.slotOrder, 1);
  assert.deepEqual(
    { c: tuesday?.cycleNumber, s: tuesday?.slotOrder },
    { c: saturday?.cycleNumber, s: saturday?.slotOrder },
  );
});

test("positionForSlot wraps to the next cycle when the slot is behind us", () => {
  const logged = [done(1, 1, "2026-06-01")];
  assert.deepEqual(positionForSlot(DEFAULT_SLOTS, logged, 1), {
    cycleNumber: 2,
    slotOrder: 1,
  });
});

test("cyclesCompleted counts finished laps, not started ones", () => {
  assert.equal(cyclesCompleted(DEFAULT_SLOTS, []), 0);
  const seven = [
    done(1, 1, "2026-06-01"),
    done(1, 3, "2026-06-03"),
    done(1, 4, "2026-06-04"),
    done(2, 1, "2026-06-08"),
    done(2, 3, "2026-06-10"),
    done(2, 4, "2026-06-11"),
    done(3, 1, "2026-06-13"),
  ];
  assert.equal(cyclesCompleted(DEFAULT_SLOTS, seven), 2);
});

test("consistency is real days a lap against planned days a lap", () => {
  const seven = [
    done(1, 1, "2026-06-01"),
    done(1, 3, "2026-06-03"),
    done(1, 4, "2026-06-04"),
    done(2, 1, "2026-06-08"),
    done(2, 3, "2026-06-10"),
    done(2, 4, "2026-06-11"),
    done(3, 1, "2026-06-13"),
  ];
  const pace = consistency(DEFAULT_SLOTS, seven);
  assert.equal(pace?.planned, 5);
  assert.equal(pace?.avgDaysPerCycle, 6);
  assert.equal(pace?.cycles, 2);
});

test("consistency says nothing until a lap is finished", () => {
  assert.equal(consistency(DEFAULT_SLOTS, []), null);
  assert.equal(consistency(DEFAULT_SLOTS, [done(1, 1, "2026-06-01")]), null);
});
