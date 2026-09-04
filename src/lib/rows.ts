/* =========================================================================
   SUPABASE.md section 8. The only file that knows Postgres and the app do
   not speak the same language.

   Two mismatches, both handled here rather than at 40 call sites:

   - Case. Postgres returns `bodyweight_factor`, the app wants
     `bodyweightFactor`.
   - Dates. IndexedDB stored real Date objects. PostgREST returns ISO
     strings, and handing a string to code that calls `.getTime()` fails —
     or worse, compares wrong and says nothing.

   `backup.ts` already revives dates for the JSON backup format. This is the
   same idea, applied at the database edge.

   Every `toRow` omits `user_id` and `id`: the database supplies both, and
   `user_id` defaults to `auth.uid()`, so sending it would be either
   redundant or a lie RLS rejects.
   ========================================================================= */

import type { Insert, Row, Update } from "./database.types";
import type {
  Exercise,
  Program,
  Session,
  SetEntry,
  Settings,
  Slot,
} from "./types";

/* ---------------------------------------------------------------- exercises */

export function exerciseFromRow(r: Row<"exercises">): Exercise {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    measure: r.measure,
    bodyweightFactor: r.bodyweight_factor,
    // All four coalesce for the same reason: a row can arrive without these
    // keys at all. A backup written before the migration is one way; a
    // database the migration has not been run against yet is the other, and
    // there `target_low` is `undefined` rather than null, which every
    // `=== null` guard downstream would wave straight through.
    targetLow: r.target_low ?? null,
    targetHigh: r.target_high ?? null,
    incrementKg: r.increment_kg ?? 2.5,
    restTargetSeconds: r.rest_target_seconds ?? 90,
    archived: r.archived,
    createdAt: new Date(r.created_at),
  };
}

/**
 * The `??` here is not defensive noise. `restoreBackup` feeds objects parsed
 * from a JSON file straight through this function, and a backup written before
 * these four columns existed has no such keys: at runtime they are `undefined`
 * while TypeScript believes they are numbers. The coalesce is what stops a
 * restore writing nulls into two not-null columns.
 */
export function exerciseToRow(e: Omit<Exercise, "id">): Insert<"exercises"> {
  return {
    name: e.name,
    category: e.category,
    measure: e.measure,
    bodyweight_factor: e.bodyweightFactor,
    target_low: e.targetLow ?? null,
    target_high: e.targetHigh ?? null,
    increment_kg: e.incrementKg ?? 2.5,
    rest_target_seconds: e.restTargetSeconds ?? 90,
    archived: e.archived,
    created_at: e.createdAt.toISOString(),
  };
}

export function exercisePatch(p: Partial<Omit<Exercise, "id">>): Update<"exercises"> {
  const out: Update<"exercises"> = {};
  if (p.name !== undefined) out.name = p.name;
  if (p.category !== undefined) out.category = p.category;
  if (p.measure !== undefined) out.measure = p.measure;
  if (p.bodyweightFactor !== undefined) out.bodyweight_factor = p.bodyweightFactor;
  if (p.targetLow !== undefined) out.target_low = p.targetLow;
  if (p.targetHigh !== undefined) out.target_high = p.targetHigh;
  if (p.incrementKg !== undefined) out.increment_kg = p.incrementKg;
  if (p.restTargetSeconds !== undefined) out.rest_target_seconds = p.restTargetSeconds;
  if (p.archived !== undefined) out.archived = p.archived;
  return out;
}

/* ----------------------------------------------------------------- programs */

export function programFromRow(r: Row<"programs">): Program {
  return {
    id: r.id,
    name: r.name,
    // jsonb round-trips as a plain array. The generated type only knows Json.
    slots: (r.slots ?? []) as unknown as Slot[],
    startDate: new Date(r.start_date),
    endDate: r.end_date ? new Date(r.end_date) : null,
    targetCycles: r.target_cycles,
    status: r.status,
  };
}

export function programToRow(p: Omit<Program, "id">): Insert<"programs"> {
  return {
    name: p.name,
    slots: p.slots as unknown as Insert<"programs">["slots"],
    start_date: p.startDate.toISOString(),
    end_date: p.endDate ? p.endDate.toISOString() : null,
    target_cycles: p.targetCycles,
    status: p.status,
  };
}

export function programPatch(p: Partial<Omit<Program, "id">>): Update<"programs"> {
  const out: Update<"programs"> = {};
  if (p.name !== undefined) out.name = p.name;
  if (p.slots !== undefined) out.slots = p.slots as unknown as Update<"programs">["slots"];
  if (p.startDate !== undefined) out.start_date = p.startDate.toISOString();
  if (p.endDate !== undefined) out.end_date = p.endDate ? p.endDate.toISOString() : null;
  if (p.targetCycles !== undefined) out.target_cycles = p.targetCycles;
  if (p.status !== undefined) out.status = p.status;
  return out;
}

/* ----------------------------------------------------------------- sessions */

export function sessionFromRow(r: Row<"sessions">): Session {
  return {
    id: r.id,
    programId: r.program_id,
    cycleNumber: r.cycle_number,
    slotOrder: r.slot_order,
    slotLabelSnap: r.slot_label_snap,
    date: new Date(r.date),
    bodyweightKg: r.bodyweight_kg,
    note: r.note,
    status: r.status,
    finishedAt: r.finished_at ? new Date(r.finished_at) : null,
  };
}

export function sessionToRow(s: Omit<Session, "id">): Insert<"sessions"> {
  return {
    program_id: s.programId,
    cycle_number: s.cycleNumber,
    slot_order: s.slotOrder,
    slot_label_snap: s.slotLabelSnap,
    date: s.date.toISOString(),
    bodyweight_kg: s.bodyweightKg,
    note: s.note,
    status: s.status,
    finished_at: s.finishedAt ? s.finishedAt.toISOString() : null,
  };
}

export function sessionPatch(p: Partial<Omit<Session, "id">>): Update<"sessions"> {
  const out: Update<"sessions"> = {};
  if (p.programId !== undefined) out.program_id = p.programId;
  if (p.cycleNumber !== undefined) out.cycle_number = p.cycleNumber;
  if (p.slotOrder !== undefined) out.slot_order = p.slotOrder;
  if (p.slotLabelSnap !== undefined) out.slot_label_snap = p.slotLabelSnap;
  if (p.date !== undefined) out.date = p.date.toISOString();
  if (p.bodyweightKg !== undefined) out.bodyweight_kg = p.bodyweightKg;
  if (p.note !== undefined) out.note = p.note;
  if (p.status !== undefined) out.status = p.status;
  // Null is a real value here — it is how Reopen puts the session back.
  if (p.finishedAt !== undefined) {
    out.finished_at = p.finishedAt ? p.finishedAt.toISOString() : null;
  }
  return out;
}

/* --------------------------------------------------------------------- sets */

export function setFromRow(r: Row<"sets">): SetEntry {
  return {
    id: r.id,
    sessionId: r.session_id,
    exerciseId: r.exercise_id,
    order: r.order,
    reps: r.reps,
    seconds: r.seconds,
    addedKg: r.added_kg,
    rpe: r.rpe,
    isWarmup: r.is_warmup,
    note: r.note,
  };
}

export function setToRow(s: Omit<SetEntry, "id">): Insert<"sets"> {
  return {
    session_id: s.sessionId,
    exercise_id: s.exerciseId,
    order: s.order,
    reps: s.reps,
    seconds: s.seconds,
    added_kg: s.addedKg,
    rpe: s.rpe,
    is_warmup: s.isWarmup,
    note: s.note,
  };
}

export function setPatch(p: Partial<Omit<SetEntry, "id">>): Update<"sets"> {
  const out: Update<"sets"> = {};
  if (p.sessionId !== undefined) out.session_id = p.sessionId;
  if (p.exerciseId !== undefined) out.exercise_id = p.exerciseId;
  if (p.order !== undefined) out.order = p.order;
  if (p.reps !== undefined) out.reps = p.reps;
  if (p.seconds !== undefined) out.seconds = p.seconds;
  if (p.addedKg !== undefined) out.added_kg = p.addedKg;
  if (p.rpe !== undefined) out.rpe = p.rpe;
  if (p.isWarmup !== undefined) out.is_warmup = p.isWarmup;
  if (p.note !== undefined) out.note = p.note;
  return out;
}

/* ----------------------------------------------------------------- settings */

export function settingsFromRow(r: Row<"settings">): Settings {
  return {
    // PLAN.md section 2: kilograms, full stop. The column is text so the
    // database could hold another unit one day; the app only reads this one.
    unit: "kg",
    lastBackupAt: r.last_backup_at ? new Date(r.last_backup_at) : null,
    backupNagDays: r.backup_nag_days,
  };
}

export function settingsToRow(s: Settings): Insert<"settings"> {
  return {
    unit: s.unit,
    last_backup_at: s.lastBackupAt ? s.lastBackupAt.toISOString() : null,
    backup_nag_days: s.backupNagDays,
  };
}
