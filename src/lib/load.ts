import type { Exercise, SetEntry } from "./types";

/* =========================================================================
   PLAN.md section 5. The core promise: load is my body plus the plate.
   Pure, no database, no React. Sprint 5 adds e1RM and volume on top.
   ========================================================================= */

/** totalLoad = (bodyweight × factor) + addedKg. addedKg can be negative. */
export function totalLoad(bodyweightKg: number, factor: number, addedKg: number) {
  return Math.round((bodyweightKg * factor + addedKg) * 10) / 10;
}

export function setLoad(set: SetEntry, exercise: Exercise, bodyweightKg: number) {
  return totalLoad(bodyweightKg, exercise.bodyweightFactor, set.addedKg);
}

/** "+20 kg" / "-15 kg" / "bodyweight". The sign is the whole meaning. */
export function formatAdded(addedKg: number) {
  if (addedKg === 0) return "bodyweight";
  return `${addedKg > 0 ? "+" : "−"}${Math.abs(addedKg)} kg`;
}

/** "5 reps" or "40 s". One of the two, never both. */
export function formatEffort(set: Pick<SetEntry, "reps" | "seconds">) {
  if (set.seconds !== null) return `${set.seconds} s`;
  return `${set.reps ?? 0} reps`;
}

/* ------------------------------------------------------------- the records */

/** Epley. Rep-based lifts only: a hold has no rep count to extrapolate from. */
export function e1rm(totalLoadKg: number, reps: number) {
  return Math.round(totalLoadKg * (1 + reps / 30) * 10) / 10;
}

/** The comparable number for a hold. Load carried, multiplied by time held. */
export function holdScore(totalLoadKg: number, seconds: number) {
  return Math.round(totalLoadKg * seconds);
}

/**
 * The single number that ranks two sets of the same exercise. e1RM for reps,
 * hold score for seconds. Null when the set has no effort logged yet, so a
 * half-filled row can never win a record.
 */
export function setScore(
  set: Pick<SetEntry, "reps" | "seconds" | "addedKg">,
  exercise: Pick<Exercise, "measure" | "bodyweightFactor">,
  bodyweightKg: number,
) {
  const load = totalLoad(bodyweightKg, exercise.bodyweightFactor, set.addedKg);
  if (exercise.measure === "seconds") {
    return set.seconds && set.seconds > 0 ? holdScore(load, set.seconds) : null;
  }
  return set.reps && set.reps > 0 ? e1rm(load, set.reps) : null;
}

/** "122.4 kg" for a lift, "3280 kg·s" for a hold. */
export function formatScore(score: number, measure: Exercise["measure"]) {
  return measure === "seconds" ? `${score} kg·s` : `${score} kg`;
}

/** What the score is called on screen. */
export function scoreLabel(measure: Exercise["measure"]) {
  return measure === "seconds" ? "hold score" : "e1RM";
}
