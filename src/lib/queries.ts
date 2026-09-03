"use client";

import { endOfDay, startOfDay } from "./date";
import {
  exerciseFromRow,
  exercisePatch,
  exerciseToRow,
  programFromRow,
  programPatch,
  programToRow,
  sessionFromRow,
  sessionPatch,
  sessionToRow,
  setFromRow,
  setPatch,
  setToRow,
} from "./rows";
import { allRows, check, maybe, supabase, unwrap } from "./supabase";
import {
  CATEGORY_LABEL,
  DEFAULT_SLOTS,
  type Exercise,
  type Session,
  type SetEntry,
  type Slot,
} from "./types";
import { invalidate } from "./useQuery";

/* =========================================================================
   The only file that talks to the database, the same as it always was. What
   changed is which database: Supabase, over the network, one account.

   Three rules IndexedDB never needed and Postgres does:

   - Every read carries an explicit `.order(...)`. Postgres guarantees no
     row order without one, and a missing one is a bug that looks random.
   - Every mutation ends in `invalidate(...tables)`, naming what it wrote.
     Nothing re-renders on its own any more, and a screen that reads none of
     those tables must not pay for a round trip to find that out.
   - Every read that can return a whole table goes through `allRows`.
     PostgREST stops at 1000 rows by default and says nothing about the ones
     it dropped.

   Ids come from the database now, so there is no `newId()`, and public
   function signatures are unchanged so no screen had to move.
   ========================================================================= */

/* ---------------------------------------------------------------- exercises */

/** Sorted by name. Archived ones are left out unless asked for. */
export async function getExercises({ includeArchived = false } = {}) {
  // IndexedDB could not index a boolean, so this filter used to run in JS.
  // Postgres has no such limit.
  const q = supabase.from("exercises").select("*").order("name");
  const rows = unwrap(
    await (includeArchived ? q : q.eq("archived", false)),
    "Reading exercises",
  );
  return rows.map(exerciseFromRow);
}

export type ExerciseDraft = Pick<
  Exercise,
  | "name"
  | "category"
  | "measure"
  | "bodyweightFactor"
  | "targetLow"
  | "targetHigh"
  | "incrementKg"
  | "restTargetSeconds"
>;

export async function addExercise(draft: ExerciseDraft) {
  const row = unwrap(
    await supabase
      .from("exercises")
      .insert(
        exerciseToRow({
          ...draft,
          name: draft.name.trim(),
          archived: false,
          createdAt: new Date(),
        }),
      )
      .select("id")
      .single(),
    "Adding the exercise",
  );
  invalidate("exercises");
  return row.id;
}

export async function updateExercise(id: string, patch: Partial<ExerciseDraft>) {
  check(
    await supabase
      .from("exercises")
      .update(
        exercisePatch({
          ...patch,
          ...(patch.name !== undefined && { name: patch.name.trim() }),
        }),
      )
      .eq("id", id),
    "Saving the exercise",
  );
  invalidate("exercises");
}

/** Soft delete. Past sets keep pointing at it, so old reports stay correct. */
export async function setArchived(id: string, archived: boolean) {
  check(
    await supabase.from("exercises").update({ archived }).eq("id", id),
    archived ? "Archiving the exercise" : "Restoring the exercise",
  );
  invalidate("exercises");
}

/* --------------------------------------------------------------------- sets */

export type SetDraft = Omit<SetEntry, "id">;

export async function addSet(draft: SetDraft) {
  const row = unwrap(
    await supabase.from("sets").insert(setToRow(draft)).select("id").single(),
    "Adding the set",
  );
  invalidate("sets");
  return row.id;
}

export async function getSetsForSession(sessionId: string) {
  const rows = unwrap(
    await supabase.from("sets").select("*").eq("session_id", sessionId).order("order"),
    "Reading the sets",
  );
  return rows.map(setFromRow);
}

/* ----------------------------------------------------------------- programs */

/** Newest start date first. Finished programs stay, for the report. */
export async function getPrograms() {
  const rows = unwrap(
    await supabase
      .from("programs")
      .select("*")
      .order("start_date", { ascending: false }),
    "Reading programs",
  );
  return rows.map(programFromRow);
}

/** One program is active at a time. Today reads this to know what is next. */
export async function getActiveProgram() {
  const rows = unwrap(
    await supabase
      .from("programs")
      .select("*")
      .eq("status", "active")
      .order("start_date", { ascending: false })
      .limit(1),
    "Reading the active program",
  );
  return rows[0] ? programFromRow(rows[0]) : null;
}

export async function getProgram(id: string) {
  const row = maybe(
    await supabase.from("programs").select("*").eq("id", id).maybeSingle(),
    "Reading the program",
  );
  return row ? programFromRow(row) : null;
}

export async function createProgram(draft: {
  name: string;
  startDate: Date;
  targetCycles: number | null;
}) {
  const row = unwrap(
    await supabase
      .from("programs")
      .insert(
        programToRow({
          name: draft.name.trim(),
          slots: DEFAULT_SLOTS.map((s) => ({ ...s })),
          startDate: draft.startDate,
          endDate: null,
          targetCycles: draft.targetCycles,
          status: "active",
        }),
      )
      .select("id")
      .single(),
    "Creating the program",
  );
  invalidate("programs");
  return row.id;
}

/**
 * Editing the loop is allowed mid-program. It never touches logged sessions:
 * every session froze its own slot label when it was saved.
 */
export async function updateProgram(
  id: string,
  patch: Partial<{
    name: string;
    slots: Slot[];
    startDate: Date;
    targetCycles: number | null;
  }>,
) {
  check(
    await supabase
      .from("programs")
      .update(
        programPatch({
          ...patch,
          ...(patch.name !== undefined && { name: patch.name.trim() }),
        }),
      )
      .eq("id", id),
    "Saving the program",
  );
  invalidate("programs");
}

export async function finishProgram(id: string, endDate: Date) {
  check(
    await supabase
      .from("programs")
      .update(programPatch({ status: "finished", endDate }))
      .eq("id", id),
    "Finishing the program",
  );
  invalidate("programs");
}

export async function reopenProgram(id: string) {
  check(
    await supabase
      .from("programs")
      .update(programPatch({ status: "active", endDate: null }))
      .eq("id", id),
    "Reopening the program",
  );
  invalidate("programs");
}

/* ----------------------------------------------------------------- sessions */

export async function getSessionsForProgram(programId: string) {
  const rows = unwrap(
    await supabase
      .from("sessions")
      .select("*")
      .eq("program_id", programId)
      .order("date", { ascending: false }),
    "Reading the sessions",
  );
  return rows.map(sessionFromRow);
}

export type HistoryRow = {
  session: Session;
  programName: string;
  /** Warm-ups are counted apart, the same way the log screen counts them. */
  workingSets: number;
  totalSets: number;
  /**
   * The heaviest working set of the session, split the way the app always
   * splits a load: what my body carried, and what the plate added. It is what
   * the day is remembered by, and it is a plain maximum, so it can never
   * disagree with the report's arithmetic.
   */
  top: { body: number; added: number } | null;
};

/**
 * Every session ever logged, newest first, across every program. Dates float,
 * so two on one day are split by their position in the loop.
 *
 * The program name rides along on the session row, so the join that used to
 * happen in JS is one nested select instead of a second query.
 */
export async function getHistory(): Promise<HistoryRow[]> {
  const [rows, sets, exercises] = await Promise.all([
    allRows("Reading history", (from, to) =>
      supabase
        .from("sessions")
        .select("*, programs(name)")
        .order("date", { ascending: false })
        .order("cycle_number", { ascending: false })
        .order("slot_order", { ascending: false })
        .range(from, to),
    ),
    allRows("Reading the sets", (from, to) =>
      supabase.from("sets").select("*").order("id").range(from, to),
    ),
    getExercises({ includeArchived: true }),
  ]);

  const factors = new Map(exercises.map((e) => [e.id, e.bodyweightFactor]));
  const bodyweights = new Map(rows.map((r) => [r.id, r.bodyweight_kg]));
  const working = new Map<string, number>();
  const total = new Map<string, number>();
  const top = new Map<string, { body: number; added: number }>();

  for (const row of sets) {
    const s = setFromRow(row);
    total.set(s.sessionId, (total.get(s.sessionId) ?? 0) + 1);
    if (s.isWarmup) continue;
    working.set(s.sessionId, (working.get(s.sessionId) ?? 0) + 1);

    const factor = factors.get(s.exerciseId);
    const kg = bodyweights.get(s.sessionId);
    if (factor === undefined || kg === undefined) continue;
    const body = Math.round(kg * factor * 10) / 10;
    const best = top.get(s.sessionId);
    if (!best || body + s.addedKg > best.body + best.added) {
      top.set(s.sessionId, { body, added: s.addedKg });
    }
  }

  return rows.map((row) => ({
    session: sessionFromRow(row),
    programName: row.programs?.name ?? "Removed program",
    workingSets: working.get(row.id) ?? 0,
    totalSets: total.get(row.id) ?? 0,
    top: top.get(row.id) ?? null,
  }));
}

/** Prefill for the next session. Null on the very first one. */
export async function lastBodyweight() {
  const rows = unwrap(
    await supabase
      .from("sessions")
      .select("bodyweight_kg")
      .order("date", { ascending: false })
      .limit(1),
    "Reading the last bodyweight",
  );
  return rows[0]?.bodyweight_kg ?? null;
}

export type SessionDraft = {
  programId: string;
  cycleNumber: number;
  slotOrder: number;
  date: Date;
  bodyweightKg: number;
  note: string;
  status: Session["status"];
};

/**
 * Freezes the slot label at save time. Renaming "Legs" to "Lower" later must
 * leave old sessions reading "Legs". PLAN.md section 3.
 */
export async function addSession(draft: SessionDraft, slots: Slot[]) {
  const slot = slots.find((s) => s.order === draft.slotOrder);
  const row = unwrap(
    await supabase
      .from("sessions")
      .insert(
        sessionToRow({
          ...draft,
          // A new session is always open: Done is the only thing that ends it.
          finishedAt: null,
          slotLabelSnap: slot
            ? slot.category
              ? `${slot.label} — ${CATEGORY_LABEL[slot.category]}`
              : slot.label
            : `Slot ${draft.slotOrder}`,
        }),
      )
      .select("id")
      .single(),
    "Starting the session",
  );
  invalidate("sessions");
  return row.id;
}

/** Sets go with the session: `on delete cascade` in the schema takes them. */
export async function deleteSession(id: string) {
  check(await supabase.from("sessions").delete().eq("id", id), "Deleting the session");
  invalidate("sessions", "sets");
}

/* ------------------------------------------------------- logging (sprint 3) */

export async function getSession(id: string) {
  const row = maybe(
    await supabase.from("sessions").select("*").eq("id", id).maybeSingle(),
    "Reading the session",
  );
  return row ? sessionFromRow(row) : null;
}

/**
 * The session being logged right now: today's, if there is one. Two on one
 * day is legal, so the furthest one in the loop wins.
 *
 * Sessions are written at local midnight, but a timestamptz comes back in
 * UTC, so "that day" is a range between the local bounds of the day.
 */
export async function sessionOnDate(programId: string, date: Date) {
  const rows = unwrap(
    await supabase
      .from("sessions")
      .select("*")
      .eq("program_id", programId)
      .gte("date", startOfDay(date).toISOString())
      .lte("date", endOfDay(date).toISOString())
      .order("cycle_number", { ascending: false })
      .order("slot_order", { ascending: false })
      .limit(1),
    "Reading today's session",
  );
  return rows[0] ? sessionFromRow(rows[0]) : null;
}

/** Autosave path. Every change on the log screen lands here immediately. */
export async function updateSession(
  id: string,
  patch: Partial<
    Pick<Session, "bodyweightKg" | "note" | "status" | "date" | "finishedAt">
  >,
) {
  check(
    await supabase.from("sessions").update(sessionPatch(patch)).eq("id", id),
    "Saving the session",
  );
  invalidate("sessions");
}

/** Deleting a set leaves a gap in the orders, so counting rows is not enough. */
async function nextOrder(sessionId: string) {
  const rows = unwrap(
    await supabase
      .from("sets")
      .select("order")
      .eq("session_id", sessionId)
      .order("order", { ascending: false })
      .limit(1),
    "Reading the set order",
  );
  return (rows[0]?.order ?? 0) + 1;
}

/** Sets are a plain ordered list, so a new one goes on the end. */
export async function appendSet(
  sessionId: string,
  draft: Omit<SetDraft, "sessionId" | "order">,
) {
  return addSet({ ...draft, sessionId, order: await nextOrder(sessionId) });
}

export async function updateSet(
  id: string,
  patch: Partial<Omit<SetEntry, "id" | "sessionId">>,
) {
  check(
    await supabase.from("sets").update(setPatch(patch)).eq("id", id),
    "Saving the set",
  );
  invalidate("sets");
}

export async function deleteSet(id: string) {
  check(await supabase.from("sets").delete().eq("id", id), "Deleting the set");
  invalidate("sets");
}

/**
 * The number to beat: the best working set of this exercise from any earlier
 * session. Best is the heaviest, then the longest or highest rep count.
 */
export async function lastSetForExercise(
  exerciseId: string,
  excludeSessionId: string,
) {
  const rows = unwrap(
    await supabase
      .from("sets")
      .select("*, sessions(date)")
      .eq("exercise_id", exerciseId)
      .eq("is_warmup", false)
      .neq("session_id", excludeSessionId)
      .order("order"),
    "Reading the last set",
  );
  if (rows.length === 0) return null;

  // The session date rides along, so picking the newest session no longer
  // needs a second round trip for the dates.
  const dated = rows
    .map((row) => ({ set: setFromRow(row), at: Date.parse(row.sessions?.date ?? "") }))
    .filter((r) => Number.isFinite(r.at));
  if (dated.length === 0) return null;

  const newest = Math.max(...dated.map((r) => r.at));
  const fromNewest = dated.filter((r) => r.at === newest).map((r) => r.set);
  fromNewest.sort(
    (a, b) =>
      b.addedKg - a.addedKg ||
      (b.reps ?? b.seconds ?? 0) - (a.reps ?? a.seconds ?? 0),
  );
  return { set: fromNewest[0], date: new Date(newest) };
}

/** The last time I trained this slot. Feeds the one-tap copy. */
export async function previousSessionForSlot(
  programId: string,
  slotOrder: number,
  excludeSessionId: string,
) {
  const rows = unwrap(
    await supabase
      .from("sessions")
      .select("*")
      .eq("program_id", programId)
      .eq("slot_order", slotOrder)
      .eq("status", "done")
      .neq("id", excludeSessionId)
      .order("date", { ascending: false })
      .limit(1),
    "Reading the last session in this slot",
  );
  if (rows.length === 0) return null;

  const session = sessionFromRow(rows[0]);
  const counted = await supabase
    .from("sets")
    .select("id", { count: "exact", head: true })
    .eq("session_id", session.id);
  if (counted.error) {
    throw new Error(`Counting that session's sets failed: ${counted.error.message}`);
  }

  const setCount = counted.count ?? 0;
  return setCount > 0 ? { session, setCount } : null;
}

/** Copies every set across, keeping order. New rows, so editing is safe. */
export async function copySetsInto(targetSessionId: string, fromSessionId: string) {
  const source = await getSetsForSession(fromSessionId);
  if (source.length === 0) return 0;

  const start = (await nextOrder(targetSessionId)) - 1;
  // One insert, not one per set. N sets were N local writes before; over the
  // network a loop would be N round trips.
  check(
    await supabase
      .from("sets")
      .insert(
        source.map((s, i) =>
          setToRow({ ...s, sessionId: targetSessionId, order: start + i + 1 }),
        ),
      ),
    "Copying the sets",
  );
  invalidate("sets");
  return source.length;
}
