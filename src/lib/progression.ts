import type { ScoredSet } from "./records";
import type { Exercise, Measure } from "./types";

/* =========================================================================
   Double progression. Work up the rep range at one weight; earn the next
   weight by hitting the top of the range twice at the same load, then start
   again at the bottom.

   Pure: no database, no React. The rule is the user's own two numbers, set per
   exercise. It is not inference and it is not a generated program -- PLAN.md
   section 12 rules both of those out, and deriving a range from history would
   be the first of them wearing a disguise.

   Band assistance needs no branch anywhere in here. Progress is always
   addedKg + increment: -20 to -17.5 is a lighter band, +20 to +22.5 is a
   heavier plate. Same arithmetic. PLAN.md section 4.
   ========================================================================= */

export type Target = { addedKg: number; effort: number };

/**
 * Reps or seconds, decided by the exercise rather than by which column happens
 * to be filled — the same rule `setScore` follows in load.ts. A row can carry
 * both: a restored backup, or a set whose exercise was re-measured after it
 * was logged. Reading the wrong one would quietly compare seconds to reps.
 */
function effortOf(s: ScoredSet, measure: Measure) {
  return (measure === "seconds" ? s.set.seconds : s.set.reps) ?? 0;
}

/** Two decimals, the same place the Steppers round to. */
function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/**
 * The top set of each past session, newest session first.
 *
 * Top means heaviest, then hardest -- the same ordering the "Last time" line
 * already uses in queries.ts. Sessions are grouped by id rather than by date,
 * because two sessions can legally land on one day.
 */
function topSetPerSession(history: ScoredSet[], measure: Measure) {
  const best = new Map<string, ScoredSet>();
  for (const s of history) {
    const held = best.get(s.set.sessionId);
    if (
      !held ||
      s.set.addedKg > held.set.addedKg ||
      (s.set.addedKg === held.set.addedKg &&
        effortOf(s, measure) > effortOf(held, measure))
    ) {
      best.set(s.set.sessionId, s);
    }
  }
  return [...best.values()].sort(newestFirst);
}

/**
 * The mirror of `oldestFirst` in records.ts, and it has to be: dates are
 * stored at local midnight, so two sessions logged on one day carry the same
 * timestamp and the date alone cannot say which came second. Position in the
 * loop breaks the tie, exactly as it does when the records are scored.
 */
function newestFirst(a: ScoredSet, b: ScoredSet) {
  return (
    b.session.date.getTime() - a.session.date.getTime() ||
    b.session.cycleNumber - a.session.cycleNumber ||
    b.session.slotOrder - a.session.slotOrder ||
    b.set.order - a.set.order
  );
}

/**
 * What to aim for on the first working set of this exercise today.
 *
 * `history` is every past working set of this exercise, excluding the session
 * being logged. Null means say nothing: no range configured, or nothing logged
 * yet. Saying nothing is always better than inventing a number.
 */
export function nextTarget(history: ScoredSet[], exercise: Exercise): Target | null {
  const { targetLow: low, targetHigh: high } = exercise;
  // A range that reads backwards was typed wrong. Say nothing rather than
  // demand a bottom that is above the top.
  if (low === null || high === null || high <= 0 || low > high) return null;

  const sessions = topSetPerSession(history, exercise.measure);
  const s1 = sessions[0];
  if (!s1) return null;
  const s2 = sessions[1];

  const step = exercise.measure === "seconds" ? 5 : 1;
  const e1 = effortOf(s1, exercise.measure);

  if (e1 >= high) {
    // Twice at the top, at the same load, is the whole rule. The equal-weight
    // check is what stops the jump firing again on the session that follows it.
    if (s2 && s2.set.addedKg === s1.set.addedKg && effortOf(s2, exercise.measure) >= high) {
      // Rounded, because two typed weights can add up to 22.500000000000004,
      // and the target is printed exactly as it comes out of here.
      return { addedKg: round2(s1.set.addedKg + exercise.incrementKg), effort: low };
    }
    return { addedKg: s1.set.addedKg, effort: high };
  }

  // Below the top: one step up from what was actually done, never from what
  // was asked for. A session that went backwards is not asked to repeat a
  // number it just missed.
  return { addedKg: s1.set.addedKg, effort: Math.min(high, e1 + step) };
}

/** "8 reps · +22.5 kg" -- the target, written the way it is spoken. */
export function formatTarget(t: Target, exercise: Exercise) {
  const unit = exercise.measure === "seconds" ? "s" : "reps";
  const added =
    t.addedKg === 0
      ? "bodyweight"
      : `${t.addedKg > 0 ? "+" : "−"}${Math.abs(t.addedKg)} kg`;
  return `${t.effort} ${unit} · ${added}`;
}
