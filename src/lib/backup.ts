"use client";

import { toDateInput } from "./date";
import { setScore, totalLoad } from "./load";
import {
  exerciseFromRow,
  exerciseToRow,
  programFromRow,
  programToRow,
  sessionFromRow,
  sessionToRow,
  setFromRow,
  setToRow,
  settingsFromRow,
  settingsToRow,
} from "./rows";
import { allRows, check, currentUserId, supabase, unwrap } from "./supabase";
import type { Exercise, Program, Session, SetEntry, Settings } from "./types";
import { invalidate } from "./useQuery";

/* =========================================================================
   PLAN.md section 9, risk one. The data used to live in one browser, and
   clearing it lost everything. It now lives in Supabase under one account,
   which is durable — but the account is still one basket, and a bad restore
   or a deleted project still ends the same way. So this file kept its job.

   The file format did not change. It holds the five tables in app shape,
   camelCase with ISO dates, so a backup written before this migration still
   restores after it. BACKUP_VERSION stays 1.

   CSV is the second escape hatch. It is readable anywhere and is never read
   back in, so it carries the computed numbers as well as the raw ones.
   ========================================================================= */

export const BACKUP_VERSION = 1;

type TableName = "exercises" | "programs" | "sessions" | "sets" | "settings";

/** JSON has no date type, so these come back as strings and are revived. */
const DATE_FIELDS: Record<TableName, string[]> = {
  exercises: ["createdAt"],
  programs: ["startDate", "endDate"],
  sessions: ["date"],
  sets: [],
  settings: ["lastBackupAt"],
};

export type Backup = {
  app: "arian";
  version: number;
  exportedAt: string;
  exercises: Exercise[];
  programs: Program[];
  sessions: Session[];
  sets: SetEntry[];
  settings: Settings[];
};

export type Counts = Record<TableName, number>;

function counts(data: Pick<Backup, TableName>): Counts {
  return {
    exercises: data.exercises.length,
    programs: data.programs.length,
    sessions: data.sessions.length,
    sets: data.sets.length,
    settings: data.settings.length,
  };
}

/** One row per account. RLS means "my settings" needs no filter. */
async function readSettings(): Promise<Settings[]> {
  const rows = unwrap(
    await supabase.from("settings").select("*").limit(1),
    "Reading settings",
  );
  return rows.map(settingsFromRow);
}

export async function buildBackup(): Promise<Backup> {
  const [exercises, programs, sessions, sets, settings] = await Promise.all([
    allRows("Reading exercises", (from, to) =>
      supabase.from("exercises").select("*").order("id").range(from, to),
    ),
    allRows("Reading programs", (from, to) =>
      supabase.from("programs").select("*").order("id").range(from, to),
    ),
    allRows("Reading sessions", (from, to) =>
      supabase.from("sessions").select("*").order("id").range(from, to),
    ),
    allRows("Reading sets", (from, to) =>
      supabase.from("sets").select("*").order("id").range(from, to),
    ),
    readSettings(),
  ]);

  return {
    app: "arian",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    exercises: exercises.map(exerciseFromRow),
    programs: programs.map(programFromRow),
    sessions: sessions.map(sessionFromRow),
    sets: sets.map(setFromRow),
    settings,
  };
}

/** How much is in the account right now. Shown on the settings screen. */
export async function dataCounts(): Promise<Counts> {
  return counts(await buildBackup());
}

function download(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** The clock is stamped only after the file is written. The nag stays honest. */
export async function downloadBackup() {
  const data = await buildBackup();
  download(
    JSON.stringify(data, null, 2),
    `arian-backup-${toDateInput(new Date())}.json`,
    "application/json",
  );
  check(
    await supabase
      .from("settings")
      .update({ last_backup_at: new Date().toISOString() })
      .eq("user_id", await currentUserId()),
    "Stamping the backup date",
  );
  invalidate("settings");
  return counts(data);
}

function revive<T>(rows: T[], fields: string[]): T[] {
  return rows.map((row) => {
    const out = { ...row } as Record<string, unknown>;
    for (const field of fields) {
      const value = out[field];
      if (typeof value === "string") out[field] = new Date(value);
    }
    return out as T;
  });
}

/** PostgREST takes a big payload badly. A year of sets is a few thousand rows. */
const CHUNK = 500;

async function insertAll<T>(
  table: "exercises" | "programs" | "sessions" | "sets",
  rows: T[],
  what: string,
) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    check(
      // The row shape is built by `rows.ts` for exactly this table.
      await supabase.from(table).insert(rows.slice(i, i + CHUNK) as never),
      what,
    );
  }
}

/** PostgREST refuses an unfiltered delete, and RLS already scopes it to me. */
const EVERY_ROW = "00000000-0000-0000-0000-000000000000";

/**
 * Replaces the account's data with the file. Not a merge: a merge would need
 * rules for two edits of one row, and there is one writer.
 *
 * Ids are re-issued rather than restored. Postgres wants uuids, and a file
 * written before this migration carries dexie's `seed-1`..`seed-7`, which are
 * not uuids. Re-issuing makes both kinds of file restore the same way; the
 * foreign keys are rewritten through the same map, so nothing is orphaned.
 */
export async function restoreBackup(text: string) {
  let data: Backup;
  try {
    data = JSON.parse(text) as Backup;
  } catch {
    throw new Error("That file is not readable JSON.");
  }

  if (!data || data.app !== "arian" || !Array.isArray(data.sessions)) {
    throw new Error("That is not an Arian backup file.");
  }
  if (data.version > BACKUP_VERSION) {
    throw new Error(
      `The file is backup version ${data.version}. This app reads up to ${BACKUP_VERSION}.`,
    );
  }

  const rows = {
    exercises: revive(data.exercises ?? [], DATE_FIELDS.exercises),
    programs: revive(data.programs ?? [], DATE_FIELDS.programs),
    sessions: revive(data.sessions ?? [], DATE_FIELDS.sessions),
    sets: revive(data.sets ?? [], DATE_FIELDS.sets),
    settings: revive(data.settings ?? [], DATE_FIELDS.settings),
  };

  const fresh = new Map<string, string>();
  const idFor = (old: string) => {
    const known = fresh.get(old);
    if (known) return known;
    const made = crypto.randomUUID();
    fresh.set(old, made);
    return made;
  };
  for (const e of rows.exercises) idFor(e.id);
  for (const p of rows.programs) idFor(p.id);
  for (const s of rows.sessions) idFor(s.id);

  // Children first: sets point at sessions and exercises, and an exercise is
  // `on delete restrict` precisely so a stray delete cannot erase history.
  for (const table of ["sets", "sessions", "programs", "exercises"] as const) {
    check(
      await supabase.from(table).delete().neq("id", EVERY_ROW),
      "Clearing the old data",
    );
  }

  // Parents first on the way back in, for the same reason.
  await insertAll(
    "exercises",
    rows.exercises.map((e) => ({ ...exerciseToRow(e), id: idFor(e.id) })),
    "Restoring exercises",
  );
  await insertAll(
    "programs",
    rows.programs.map((p) => ({ ...programToRow(p), id: idFor(p.id) })),
    "Restoring programs",
  );
  await insertAll(
    "sessions",
    rows.sessions.map((s) => ({
      ...sessionToRow(s),
      id: idFor(s.id),
      program_id: idFor(s.programId),
    })),
    "Restoring sessions",
  );
  await insertAll(
    "sets",
    rows.sets.map((s) => ({
      ...setToRow(s),
      session_id: idFor(s.sessionId),
      exercise_id: idFor(s.exerciseId),
    })),
    "Restoring sets",
  );

  // The account always has a settings row, created with it. A file with none
  // used to leave the table empty for good and the nag would never fire.
  const settings = rows.settings[0] ?? {
    unit: "kg" as const,
    lastBackupAt: null,
    backupNagDays: 14,
  };
  check(
    await supabase
      .from("settings")
      .upsert({ ...settingsToRow(settings), user_id: await currentUserId() }),
    "Restoring settings",
  );

  invalidate();
  return counts({ ...rows, settings: [settings] });
}

/* ---------------------------------------------------------------- the nag */

export type BackupStatus = {
  lastBackupAt: Date | null;
  daysSince: number | null;
  nagDays: number;
  /** Nothing logged means nothing to lose, so the nag stays quiet. */
  due: boolean;
};

export async function backupStatus(): Promise<BackupStatus> {
  const [settings, counted] = await Promise.all([
    readSettings(),
    supabase.from("sessions").select("id", { count: "exact", head: true }),
  ]);
  if (counted.error) {
    throw new Error(`Counting the sessions failed: ${counted.error.message}`);
  }

  const lastBackupAt = settings[0]?.lastBackupAt ?? null;
  const nagDays = settings[0]?.backupNagDays ?? 14;
  const daysSince = lastBackupAt
    ? Math.floor((Date.now() - lastBackupAt.getTime()) / 86_400_000)
    : null;

  return {
    lastBackupAt,
    daysSince,
    nagDays,
    due: (counted.count ?? 0) > 0 && (daysSince === null || daysSince >= nagDays),
  };
}

/* ---------------------------------------------------------------- the CSV */

/** RFC 4180: quote every cell, double the inner quotes. Notes hold commas. */
function cell(value: string | number | null) {
  return '"' + String(value ?? "").replace(/"/g, '""') + '"';
}

const CSV_HEADER = [
  "date",
  "program",
  "cycle",
  "slot",
  "sessionStatus",
  "bodyweightKg",
  "exercise",
  "category",
  "measure",
  "setOrder",
  "isWarmup",
  "reps",
  "seconds",
  "addedKg",
  "totalLoadKg",
  "score",
  "rpe",
  "setNote",
  "sessionNote",
];

/** Every set, one row each, oldest first. Warm-ups included: this is the log. */
export async function buildSetsCsv() {
  const data = await buildBackup();
  const sessions = new Map(data.sessions.map((s) => [s.id, s]));
  const programs = new Map(data.programs.map((p) => [p.id, p]));
  const exercises = new Map(data.exercises.map((e) => [e.id, e]));

  const rows: Array<{ set: SetEntry; session: Session }> = [];
  for (const set of data.sets) {
    const session = sessions.get(set.sessionId);
    if (session) rows.push({ set, session });
  }
  rows.sort(
    (a, b) =>
      a.session.date.getTime() - b.session.date.getTime() ||
      a.session.cycleNumber - b.session.cycleNumber ||
      a.session.slotOrder - b.session.slotOrder ||
      a.set.order - b.set.order,
  );

  const lines = [CSV_HEADER.join(",")];
  for (const { set, session } of rows) {
    const exercise: Exercise | undefined = exercises.get(set.exerciseId);
    const program: Program | undefined = programs.get(session.programId);
    lines.push(
      [
        toDateInput(session.date),
        program?.name ?? "",
        session.cycleNumber,
        session.slotLabelSnap,
        session.status,
        session.bodyweightKg,
        exercise?.name ?? "Removed exercise",
        exercise?.category ?? "",
        exercise?.measure ?? "",
        set.order,
        set.isWarmup ? "yes" : "no",
        set.reps,
        set.seconds,
        set.addedKg,
        exercise
          ? totalLoad(session.bodyweightKg, exercise.bodyweightFactor, set.addedKg)
          : "",
        exercise ? setScore(set, exercise, session.bodyweightKg) : "",
        set.rpe,
        set.note,
        session.note,
      ]
        .map(cell)
        .join(","),
    );
  }
  return { csv: lines.join("\r\n"), rows: rows.length };
}

export async function downloadSetsCsv() {
  const { csv, rows } = await buildSetsCsv();
  download(csv, `arian-sets-${toDateInput(new Date())}.csv`, "text/csv;charset=utf-8");
  return rows;
}
