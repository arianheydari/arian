"use client";

import { consistency, cyclesCompleted, workSlots } from "./cycle";
import { setScore, splitGain, totalLoad, type Gain } from "./load";
import { getExercises, getProgram, getSessionsForProgram } from "./queries";
import { scoredSetsByExercise, type ScoredSet } from "./records";
import { setFromRow } from "./rows";
import { allRows, supabase } from "./supabase";
import type { Exercise, Program, Session, SetEntry } from "./types";

/* =========================================================================
   PLAN.md section 8. The payoff: one program in, real answers out.

   Nothing here re-derives a rule that already exists. e1RM, hold score and
   total load come from `load.ts`; cycle position and consistency come from
   `cycle.ts`; personal records come from `records.ts`. The report is only
   allowed to arrange those numbers, never to invent a second version of one,
   because a report that disagrees with the gym screen is worse than no report.

   Records stay global on purpose. A set from an earlier program still holds
   the bar, so a PR inside this program is a real PR, not a local high score.

   Moving to Supabase changed the four reads at the top of `buildReport` and
   nothing below them. No derived number is stored in Postgres, for the same
   reason it was never stored in IndexedDB.
   ========================================================================= */

/** The x axis of every time chart. Session index, never a calendar week. */
export type SessionPoint = {
  /** 1-based, oldest first. Done sessions only: a skip has no numbers. */
  index: number;
  session: Session;
  /** Bodyweight half of the working volume, in kg. */
  bodyVolume: number;
  /** Plate half. Negative when the set was band-assisted. */
  addedVolume: number;
  volume: number;
  workingSets: number;
};

export type LadderPoint = {
  index: number;
  date: Date;
  /** Best working set of the day: e1RM for reps, hold score for holds. */
  score: number;
  /** The same set with the plate taken off. The gap is the program. */
  baseline: number;
  isPr: boolean;
  /** What the split needs: the set behind the score, and the body under it. */
  bodyweightKg: number;
  addedKg: number;
  reps: number;
};

export type ExerciseSeries = {
  exercise: Exercise;
  points: LadderPoint[];
  first: number;
  last: number;
  best: number;
  deltaKg: number;
  /** Null when there is only one session to compare, or a zero baseline. */
  deltaPct: number | null;
  /** Null when the question does not apply. See splitGain in load.ts. */
  split: Gain | null;
  /** Load times reps, or load times seconds. One bar of the volume grid. */
  work: number[];
  totalWork: number;
};

export type RibbonState = "done" | "skipped" | "rest" | "empty";

export type RibbonCell = {
  slotOrder: number;
  label: string;
  state: RibbonState;
  hasPr: boolean;
};

export type RibbonCycle = { cycleNumber: number; cells: RibbonCell[] };

/** One completed lap of the loop, measured start to start. */
export type CadencePoint = { cycleNumber: number; days: number };

export type EffortPoint = {
  load: number;
  rpe: number;
  /** 0 for the first session, 1 for the last. Drives the fade. */
  recency: number;
  label: string;
};

export type Narrative = {
  gain: ExerciseSeries | null;
  stall: ExerciseSeries | null;
  best: SessionPoint | null;
};

export type Report = {
  program: Program;
  /** Every session, oldest first, skipped ones included. */
  all: Session[];
  points: SessionPoint[];
  skipped: number;
  cyclesCompleted: number;
  cyclesStarted: number;
  workSlotsPerCycle: number;
  plannedSessions: number;
  volume: number;
  bodyweight: { first: number; last: number; delta: number } | null;
  consistency: ReturnType<typeof consistency>;
  series: ExerciseSeries[];
  ribbon: RibbonCycle[];
  cadence: CadencePoint[];
  effort: EffortPoint[];
  /** PR sets logged inside this program, newest first. */
  prs: ScoredSet[];
  narrative: Narrative;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** PLAN.md section 5. Warm-ups are excluded. A hold has no reps, so no volume. */
function setVolume(set: SetEntry, exercise: Exercise, bodyweightKg: number) {
  if (set.isWarmup || !set.reps) return null;
  return {
    body: bodyweightKg * exercise.bodyweightFactor * set.reps,
    added: set.addedKg * set.reps,
  };
}

/**
 * Work done by one set, in whatever unit that lift is measured in: kg·reps for
 * a lift, kg·s for a hold. Only ever compared with itself, one sparkline per
 * exercise, so the two units never share a scale.
 */
function setWork(set: SetEntry, exercise: Exercise, bodyweightKg: number) {
  if (set.isWarmup) return 0;
  const load = totalLoad(bodyweightKg, exercise.bodyweightFactor, set.addedKg);
  const effort = exercise.measure === "seconds" ? set.seconds : set.reps;
  return effort ? load * effort : 0;
}

/** Oldest first. Two sessions on one day are split by their place in the loop. */
function oldestFirst(a: Session, b: Session) {
  return (
    a.date.getTime() - b.date.getTime() ||
    a.cycleNumber - b.cycleNumber ||
    a.slotOrder - b.slotOrder
  );
}

/**
 * The woven band of PLAN.md section 7.1. Cells come from the current template,
 * plus any slot a session sits in that the template has since dropped, so
 * editing the loop can never hide a workout that was really done.
 */
function buildRibbon(
  program: Program,
  sessions: Session[],
  cyclesStarted: number,
  prSessionIds: Set<string>,
): RibbonCycle[] {
  const cycles: RibbonCycle[] = [];

  for (let c = 1; c <= cyclesStarted; c++) {
    const here = sessions.filter((s) => s.cycleNumber === c);
    const orders = new Set(program.slots.map((s) => s.order));
    for (const s of here) orders.add(s.slotOrder);

    const cells = [...orders]
      .sort((a, b) => a - b)
      .map((order): RibbonCell => {
        const slot = program.slots.find((s) => s.order === order);
        const session = here.find((s) => s.slotOrder === order);
        const state: RibbonState = session
          ? session.status === "done"
            ? "done"
            : "skipped"
          : slot?.kind === "rest"
            ? "rest"
            : "empty";
        return {
          slotOrder: order,
          label: session?.slotLabelSnap ?? slot?.label ?? `Slot ${order}`,
          state,
          hasPr: Boolean(session && prSessionIds.has(session.id)),
        };
      });

    cycles.push({ cycleNumber: c, cells });
  }
  return cycles;
}

/**
 * PLAN.md section 7.6. A lap is measured from the first session of one cycle
 * to the first session of the next, so only laps with a successor can be
 * measured. The cycle in progress has no length yet, and is left out.
 */
function buildCadence(sessions: Session[]): CadencePoint[] {
  const starts = new Map<number, number>();
  for (const s of sessions) {
    const t = s.date.getTime();
    const known = starts.get(s.cycleNumber);
    if (known === undefined || t < known) starts.set(s.cycleNumber, t);
  }

  const points: CadencePoint[] = [];
  for (const [cycleNumber, start] of [...starts].sort((a, b) => a[0] - b[0])) {
    const next = starts.get(cycleNumber + 1);
    if (next === undefined) continue;
    points.push({ cycleNumber, days: round1((next - start) / 86_400_000) });
  }
  return points;
}

/** Everything the report screen needs, for one program. */
export async function buildReport(programId: string): Promise<Report | null> {
  const program = await getProgram(programId);
  if (!program) return null;

  const [sessions, exerciseList] = await Promise.all([
    getSessionsForProgram(programId),
    getExercises({ includeArchived: true }),
  ]);

  const all = [...sessions].sort(oldestFirst);
  const done = all.filter((s) => s.status === "done");
  const sessionIds = new Set(done.map((s) => s.id));

  const exercises = new Map(exerciseList.map((e) => [e.id, e]));

  // Every set, then filtered to this program. Same as it was locally: a
  // program's sessions can outnumber what fits in one `in` filter's URL, and
  // the whole table has to be paged either way.
  //
  // Scoring is global — a set from an earlier program still holds the bar —
  // so it reads the table again with the sessions attached. The two reads
  // need nothing from each other, so they go out together.
  const [setRows, scoredByExercise] = await Promise.all([
    allRows("Reading the sets", (from, to) =>
      supabase.from("sets").select("*").order("id").range(from, to),
    ),
    scoredSetsByExercise(exerciseList),
  ]);

  const sets = setRows
    .map(setFromRow)
    .filter((s) => sessionIds.has(s.sessionId))
    .sort((a, b) => a.order - b.order);

  const setsBySession = new Map<string, SetEntry[]>();
  for (const set of sets) {
    const list = setsBySession.get(set.sessionId);
    if (list) list.push(set);
    else setsBySession.set(set.sessionId, [set]);
  }

  /* ------------------------------------------------ per session: the volume */
  const points: SessionPoint[] = done.map((session, i) => {
    let bodyVolume = 0;
    let addedVolume = 0;
    let workingSets = 0;
    for (const set of setsBySession.get(session.id) ?? []) {
      const exercise = exercises.get(set.exerciseId);
      if (!exercise) continue;
      if (!set.isWarmup) workingSets++;
      const v = setVolume(set, exercise, session.bodyweightKg);
      if (!v) continue;
      bodyVolume += v.body;
      addedVolume += v.added;
    }
    return {
      index: i + 1,
      session,
      bodyVolume: round1(bodyVolume),
      addedVolume: round1(addedVolume),
      volume: round1(bodyVolume + addedVolume),
      workingSets,
    };
  });

  /* ------------------------------------------- per exercise: the strength */
  const trained = [...new Set(sets.filter((s) => !s.isWarmup).map((s) => s.exerciseId))];
  const indexOf = new Map(points.map((p) => [p.session.id, p.index]));

  const series: ExerciseSeries[] = [];
  const prs: ScoredSet[] = [];

  for (const exerciseId of trained) {
    const exercise = exercises.get(exerciseId);
    if (!exercise) continue;

    // Global scoring, filtered to this program. Same engine as the gym screen.
    const scored = scoredByExercise.get(exerciseId) ?? [];
    const mine = scored.filter((row) => sessionIds.has(row.session.id));
    prs.push(...mine.filter((row) => row.isPr));

    // Best working set per session is the day's number. One point per day.
    const byIndex = new Map<number, LadderPoint>();
    for (const row of mine) {
      const index = indexOf.get(row.session.id);
      if (index === undefined) continue;
      const baseline =
        setScore({ ...row.set, addedKg: 0 }, exercise, row.session.bodyweightKg) ?? 0;
      const held = byIndex.get(index);
      if (!held || row.score > held.score) {
        byIndex.set(index, {
          index,
          date: row.session.date,
          score: row.score,
          baseline,
          isPr: row.isPr || Boolean(held?.isPr),
          bodyweightKg: row.session.bodyweightKg,
          addedKg: row.set.addedKg,
          reps: row.set.reps ?? 0,
        });
      } else if (row.isPr) {
        held.isPr = true;
      }
    }

    const ladder = [...byIndex.values()].sort((a, b) => a.index - b.index);
    if (ladder.length === 0) continue;

    const work = points.map((p) =>
      round1(
        (setsBySession.get(p.session.id) ?? [])
          .filter((s) => s.exerciseId === exerciseId)
          .reduce((sum, s) => sum + setWork(s, exercise, p.session.bodyweightKg), 0),
      ),
    );

    const first = ladder[0].score;
    const last = ladder[ladder.length - 1].score;
    series.push({
      exercise,
      points: ladder,
      first,
      last,
      best: Math.max(...ladder.map((p) => p.score)),
      deltaKg: round1(last - first),
      deltaPct:
        ladder.length > 1 && first > 0 ? round1(((last - first) / first) * 100) : null,
      split:
        exercise.measure === "reps" && ladder.length > 1
          ? splitGain(ladder[0], ladder[ladder.length - 1], exercise.bodyweightFactor)
          : null,
      work,
      totalWork: round1(work.reduce((a, b) => a + b, 0)),
    });
  }

  series.sort((a, b) => a.exercise.name.localeCompare(b.exercise.name));
  prs.sort(
    (a, b) => b.session.date.getTime() - a.session.date.getTime() || b.set.order - a.set.order,
  );

  /* ---------------------------------------------------- the effort scatter */
  const effort: EffortPoint[] = [];
  const span = Math.max(1, points.length - 1);
  for (const p of points) {
    for (const set of setsBySession.get(p.session.id) ?? []) {
      const exercise = exercises.get(set.exerciseId);
      if (!exercise || set.isWarmup || set.rpe === null) continue;
      effort.push({
        load: totalLoad(p.session.bodyweightKg, exercise.bodyweightFactor, set.addedKg),
        rpe: set.rpe,
        recency: (p.index - 1) / span,
        label: `${exercise.name}, session ${p.index}`,
      });
    }
  }

  /* ----------------------------------------------------- the headline rows */
  const cyclesStarted = all.reduce((max, s) => Math.max(max, s.cycleNumber), 0);
  const perCycle = workSlots(program.slots).length;

  const volume = round1(points.reduce((sum, p) => sum + p.volume, 0));
  const bodyweight =
    points.length > 0
      ? {
          first: points[0].session.bodyweightKg,
          last: points[points.length - 1].session.bodyweightKg,
          delta: round1(
            points[points.length - 1].session.bodyweightKg - points[0].session.bodyweightKg,
          ),
        }
      : null;

  const comparable = series.filter((s) => s.deltaPct !== null);
  const narrative: Narrative = {
    gain:
      comparable.length > 0
        ? comparable.reduce((a, b) => (b.deltaPct! > a.deltaPct! ? b : a))
        : null,
    stall:
      comparable.length > 1
        ? comparable.reduce((a, b) => (b.deltaPct! < a.deltaPct! ? b : a))
        : null,
    best:
      points.length > 0 ? points.reduce((a, b) => (b.volume > a.volume ? b : a)) : null,
  };

  return {
    program,
    all,
    points,
    skipped: all.length - done.length,
    cyclesCompleted: cyclesCompleted(program.slots, all),
    cyclesStarted,
    workSlotsPerCycle: perCycle,
    plannedSessions: perCycle * cyclesStarted,
    volume,
    bodyweight,
    consistency: consistency(program.slots, all),
    series,
    ribbon: buildRibbon(
      program,
      all,
      cyclesStarted,
      new Set(prs.map((p) => p.session.id)),
    ),
    cadence: buildCadence(all),
    effort,
    prs,
    narrative,
  };
}

/** "+12.4 kg" / "−3 kg" / "no change". The sign carries the whole message. */
export function formatDelta(n: number, unit = "kg") {
  if (n === 0) return `no change`;
  return `${n > 0 ? "+" : "−"}${Math.abs(n)} ${unit}`;
}

/** Big numbers get thousands separators. 128,400 kg is a year of work. */
export function formatBig(n: number) {
  return Math.round(n).toLocaleString();
}
