"use client";

import { setScore } from "./load";
import { getExercises } from "./queries";
import { sessionFromRow, setFromRow } from "./rows";
import { allRows, supabase, unwrap } from "./supabase";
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

   The arithmetic below is untouched by the move to Supabase, and untouched
   again by the move to one read. What changed is how many reads it takes:
   scoring was written per exercise and every caller had a loop around it, so
   the PR badges on the log screen cost one round trip per exercise in the
   session and the records list cost one per exercise ever trained. Scoring is
   grouped now — one paged read answers the whole question — and the per
   exercise function is a thin call into it, so nothing above had to change
   its shape.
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

/**
 * The working sets of the given exercises, in one paged read however many
 * exercises are asked for.
 *
 * `only` narrows the read to a handful of exercise ids — the log screen wants
 * the four lifts in front of it, not the forty in the account. Leave it out
 * and the whole table is scored, which is what the records list needs.
 *
 * The session comes back embedded, so a set already knows the bodyweight it
 * was lifted at. That used to be a second read.
 */
function readWorkingSets(only?: string[]) {
  if (only?.length === 0) return Promise.resolve([]);
  return allRows("Reading the sets", (from, to) => {
    const q = supabase
      .from("sets")
      .select("*, sessions(*)")
      .eq("is_warmup", false);
    return (only ? q.in("exercise_id", only) : q).order("id").range(from, to);
  });
}

type WorkingSetRow = Awaited<ReturnType<typeof readWorkingSets>>[number];

/** The scoring itself. No database, so it is the same pass for every caller. */
export function scoreRows(rows: WorkingSetRow[], exercises: Exercise[]) {
  const byExercise = new Map<string, ScoredSet[]>();
  const known = new Map(exercises.map((e) => [e.id, e]));

  for (const row of rows) {
    if (!row.sessions) continue;
    const exercise = known.get(row.exercise_id);
    if (!exercise) continue;
    const session = sessionFromRow(row.sessions);
    const set = setFromRow(row);
    const score = setScore(set, exercise, session.bodyweightKg);
    if (score === null) continue;
    const list = byExercise.get(row.exercise_id);
    const scored: ScoredSet = { set, session, exercise, score, isPr: false };
    if (list) list.push(scored);
    else byExercise.set(row.exercise_id, [scored]);
  }

  // A record only ever climbs, so one pass in date order finds every one.
  for (const scored of byExercise.values()) {
    scored.sort(oldestFirst);
    let best = Number.NEGATIVE_INFINITY;
    for (const row of scored) {
      if (row.score > best) {
        row.isPr = true;
        best = row.score;
      }
    }
  }
  return byExercise;
}

/**
 * Every working set of the given exercises, scored and flagged, grouped by
 * exercise. One paged read, however many exercises are asked for. The report
 * and the records list both take the whole map; the log screen narrows it to
 * the lifts in front of it.
 */
export async function scoredSetsByExercise(exercises: Exercise[], only?: string[]) {
  return scoreRows(await readWorkingSets(only), exercises);
}

/**
 * The PR sets in one session, and the history that decided them. This is what
 * puts the badge on a row.
 *
 * Both come out of the same read: the scored map was already built here and
 * then thrown away, and the progression target on the log screen is the thing
 * that wanted it. Widening the return value costs no round trip.
 */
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

  const prIds = new Set<string>();
  const byExercise = new Map<string, ScoredSet[]>();
  if (exerciseIds.length === 0) return { prIds, byExercise };

  // Both reads answer at once: neither one needs the other's rows, and this
  // runs on every edit to an open session, so it is the read that has to be
  // cheap. Three round trips became two, and the two no longer grow with the
  // number of lifts in the session.
  const [exercises, working] = await Promise.all([
    getExercises({ includeArchived: true }),
    readWorkingSets(exerciseIds),
  ]);

  for (const [exerciseId, scored] of scoreRows(working, exercises)) {
    byExercise.set(exerciseId, scored);
    for (const row of scored) {
      if (row.isPr && row.set.sessionId === sessionId) prIds.add(row.set.id);
    }
  }
  return { prIds, byExercise };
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
  const byExercise = await scoredSetsByExercise(exercises);

  const rows: RecordRow[] = [];
  for (const exercise of exercises) {
    const scored = byExercise.get(exercise.id);
    if (!scored || scored.length === 0) continue;
    const prs = scored.filter((s) => s.isPr).reverse();
    rows.push({ exercise, best: prs[0], prs, workingSets: scored.length });
  }
  return rows;
}
