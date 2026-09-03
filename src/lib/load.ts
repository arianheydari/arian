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

/* -------------------------------------------------------------- the plates */

/**
 * Competition plate weights, heaviest first, and the colour every gym on
 * earth already agrees on. The load bar draws these, so a bar is not an
 * abstract accent — it is the plates you would hang on the belt.
 */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export type Plate = (typeof PLATES)[number];

const PLATE_TOKEN: Record<Plate, string> = {
  25: "var(--color-plate-25)",
  20: "var(--color-plate-20)",
  15: "var(--color-plate-15)",
  10: "var(--color-plate-10)",
  5: "var(--color-plate-5)",
  2.5: "var(--color-plate-2)",
  1.25: "var(--color-plate-1)",
};

export function plateColor(kg: Plate) {
  return PLATE_TOKEN[kg];
}

/**
 * Breaks added weight into the plates you would actually pick up: greedy,
 * heaviest first, which is how anyone loads a belt. Anything left under the
 * smallest plate is left undrawn rather than rounded up onto a plate that is
 * not on the belt, so the segments never add up to more than the number
 * printed beside them.
 *
 * Only meaningful for positive weight. Band assistance is negative and is
 * drawn as a notch taken back off the mass, not as plates.
 */
export function platesFor(addedKg: number): Plate[] {
  if (addedKg <= 0) return [];
  const out: Plate[] = [];
  let left = addedKg;
  for (const p of PLATES) {
    // Guard the loop: 40 plates is already an unreadable bar, and a rounding
    // remainder must never spin here forever.
    while (left >= p - 1e-9 && out.length < 40) {
      out.push(p);
      left = Math.round((left - p) * 1000) / 1000;
    }
  }
  // Whatever is left is smaller than the smallest plate, or the loop guard
  // above stopped early. Either way it is not a plate you could hang, so it is
  // not drawn. The bar must never claim more weight than was logged.
  return out;
}

/** "20 + 10 + 2.5" — the loadout, written the way you would say it. */
export function formatLoadout(addedKg: number) {
  const plates = platesFor(addedKg);
  return plates.length > 0 ? plates.join(" + ") : "";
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
