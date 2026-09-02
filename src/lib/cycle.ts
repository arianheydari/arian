import type { Session, Slot } from "./types";

/* =========================================================================
   The cycle engine. PLAN.md section 3: the app tracks position in the loop,
   not the weekday. These functions are pure and never touch the database,
   so the same rules can be tested and reused by the report in sprint 5.
   ========================================================================= */

export type Position = { cycleNumber: number; slotOrder: number };

/** Work slots only, in loop order. Rest slots are never logged as sessions. */
export function workSlots(slots: Slot[]) {
  return slots.filter((s) => s.kind === "work").sort((a, b) => a.order - b.order);
}

/** Planned length of one lap of the loop, in days. Rest days count. */
export function plannedCycleLength(slots: Slot[]) {
  return slots.length;
}

/**
 * The next work slot after `from`, wrapping into the next cycle at the end.
 * Rest slots are skipped here, which is the whole of "skip forward".
 * `from` of null means the program has no sessions yet.
 *
 * Written as "first work slot with a higher order", so a loop edit that
 * deletes or renumbers slots still lands somewhere sensible.
 */
export function advance(slots: Slot[], from: Position | null): Position | null {
  const work = workSlots(slots);
  if (work.length === 0) return null;
  if (!from) return { cycleNumber: 1, slotOrder: work[0].order };

  const next = work.find((s) => s.order > from.slotOrder);
  return next
    ? { cycleNumber: from.cycleNumber, slotOrder: next.order }
    : { cycleNumber: from.cycleNumber + 1, slotOrder: work[0].order };
}

/**
 * How far the program has got. This is the furthest position reached, not the
 * newest date: backdating a forgotten session must not rewind the loop.
 */
export function furthestPosition(sessions: Session[]): Position | null {
  let best: Position | null = null;
  for (const s of sessions) {
    const here = { cycleNumber: s.cycleNumber, slotOrder: s.slotOrder };
    if (
      !best ||
      here.cycleNumber > best.cycleNumber ||
      (here.cycleNumber === best.cycleNumber && here.slotOrder > best.slotOrder)
    ) {
      best = here;
    }
  }
  return best;
}

/** What to train next. Null when the loop has no work slots at all. */
export function nextUp(slots: Slot[], sessions: Session[]) {
  const pos = advance(slots, furthestPosition(sessions));
  if (!pos) return null;
  const slot = slots.find((s) => s.order === pos.slotOrder) ?? null;
  return { ...pos, slot };
}

/**
 * The cycle number a session gets when I override the slot for today.
 * Position only ever moves forward, so picking a slot behind the next one
 * means I have wrapped into the following cycle.
 */
export function positionForSlot(
  slots: Slot[],
  sessions: Session[],
  slotOrder: number,
): Position {
  const next = nextUp(slots, sessions);
  if (!next) return { cycleNumber: 1, slotOrder };
  return {
    cycleNumber: slotOrder >= next.slotOrder ? next.cycleNumber : next.cycleNumber + 1,
    slotOrder,
  };
}

/** A cycle counts as done once the loop has moved past it. */
export function cyclesCompleted(slots: Slot[], sessions: Session[]) {
  const next = nextUp(slots, sessions);
  return next ? next.cycleNumber - 1 : 0;
}

/**
 * PLAN.md section 5. Planned is 5 days. If my true average is 6.4, I am
 * slipping. Null until at least one full cycle is behind me.
 */
export function consistency(slots: Slot[], sessions: Session[]) {
  const cycles = cyclesCompleted(slots, sessions);
  if (cycles < 1 || sessions.length < 2) return null;

  const times = sessions.map((s) => s.date.getTime());
  const days = (Math.max(...times) - Math.min(...times)) / 86_400_000;
  const planned = plannedCycleLength(slots);
  const avgDaysPerCycle = days / cycles;

  return { avgDaysPerCycle, planned, slip: avgDaysPerCycle - planned, cycles };
}
