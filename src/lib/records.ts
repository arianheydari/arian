"use client";

import { setScore } from "./load";
import { getExercises } from "./queries";
import { exerciseFromRow, sessionFromRow, setFromRow } from "./rows";
import { allRows, maybe, supabase, unwrap } from "./supabase";
import type { Exercise, Session, SetEntry } from "./types";

/* =========================================================================
   PLAN.md section 5. A set is a PR when its e1RM (or hold score) beats every
   previous set of that exercise.

   Two rules follow from that sentence:
   - Warm-ups never count, neither as a record nor as the bar to beat. A
     warm-up is not a number to beat. Same rule as `lastSetForExercise`.
   - The first working set of an exercise is a PR. There is nothing above it,
     so it is the baseline the rest of the program is measured against.

   The score depends on the bodyweight of its own session, because load is body
   plus plate. Correcting a session's bodyweight therefore re-reads the records,
   which is the honest answer, not a bug.

   The arithmetic below is untouched by the move to Supabase. Only the four
   reads at the top changed: each one now brings its session along, so the
   scoring loop never has to go back for a date or a bodyweight.
   ========================================================================= */

export type ScoredSet = {
  set: SetEntry;
  session: Session;
  exercise: Exercise;
  score: number;
  isPr: boolean;
};

/**
 * Oldest first. Dates float, so two sessions on one day are separated by their
 * position in the loop, then by the order the sets were written.
 */
function oldestFirst(a: ScoredSet, b: ScoredSet) {
  return (
    a.session.date.getTime() - b.session.date.getTime() ||
    a.session.cycleNumber - b.session.cycleNumber ||
    a.session.slotOrder - b.session.slotOrder ||
    a.set.order - b.set.order
  );
}

async function getExercise(id: string) {
  const row = maybe(
    await supabase.from("exercises").select("*").eq("id", id).maybeSingle(),
    "Reading the exercise",
  );
  return row ? exerciseFromRow(row) : null;
}

/** Every working set of one exercise, oldest first, flagged as it stood then. */
export async function scoredSetsForExercise(exerciseId: string, known?: Exercise) {
  const exercise = known ?? (await getExercise(exerciseId));
  if (!exercise) return [];

  // The session comes back embedded, so a set already knows the bodyweight it
  // was lifted at. That used to be a second bulkGet.
  const rows = await allRows("Reading the sets", (from, to) =>
    supabase
      .from("sets")
      .select("*, sessions(*)")
      .eq("exercise_id", exerciseId)
      .eq("is_warmup", false)
      .order("id")
      .range(from, to),
  );
  if (rows.length === 0) return [];

  const scored: ScoredSet[] = [];
  for (const row of rows) {
    if (!row.sessions) continue;
    const session = sessionFromRow(row.sessions);
    const set = setFromRow(row);
    const score = setScore(set, exercise, session.bodyweightKg);
    if (score === null) continue;
    scored.push({ set, session, exercise, score, isPr: false });
  }

  scored.sort(oldestFirst);
  let best = Number.NEGATIVE_INFINITY;
  for (const row of scored) {
    if (row.score > best) {
      row.isPr = true;
      best = row.score;
    }
  }
  return scored;
}

/** The PR sets in one session. This is what puts the badge on a row. */
export async function prSetIdsForSession(sessionId: string) {
  const rows = unwrap(
    await supabase
      .from("sets")
      .select("exercise_id")
      .eq("session_id", sessionId)
      .eq("is_warmup", false)
      .order("order"),
    "Reading the sets",
  );
  const exerciseIds = [...new Set(rows.map((r) => r.exercise_id))];

  const out = new Set<string>();
  for (const exerciseId of exerciseIds) {
    for (const row of await scoredSetsForExercise(exerciseId)) {
      if (row.isPr && row.set.sessionId === sessionId) out.add(row.set.id);
    }
  }
  return out;
}

export type RecordRow = {
  exercise: Exercise;
  /** The standing record: PRs only climb, so it is the newest one. */
  best: ScoredSet;
  /** Newest first. The climb, read top to bottom. */
  prs: ScoredSet[];
  workingSets: number;
};

/**
 * One row per exercise that has ever been trained. Archived exercises stay in
 * the list: history is immutable, and an old record is still a record.
 */
export async function allRecords(): Promise<RecordRow[]> {
  const exercises = await getExercises({ includeArchived: true });

  const rows: RecordRow[] = [];
  for (const exercise of exercises) {
    const scored = await scoredSetsForExercise(exercise.id, exercise);
    if (scored.length === 0) continue;
    const prs = scored.filter((s) => s.isPr).reverse();
    rows.push({ exercise, best: prs[0], prs, workingSets: scored.length });
  }
  return rows;
}
