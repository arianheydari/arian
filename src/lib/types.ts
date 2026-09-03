/* =========================================================================
   The five tables from PLAN.md section 4, as TypeScript.

   These were in db.ts next to the Dexie schema. Storage moved to Supabase
   (SUPABASE.md), so the shapes live on their own here: the app still speaks
   camelCase and real Date objects, and `rows.ts` is the only file that knows
   Postgres speaks snake_case and ISO strings.

   History is immutable: exercises are archived, never deleted.
   ========================================================================= */

export type Category = "pull" | "push" | "legs" | "core" | "other";
export type Measure = "reps" | "seconds";

export type Exercise = {
  id: string;
  name: string;
  category: Category;
  /** Holds are seconds, not reps. */
  measure: Measure;
  /** 1.0 pull-up/dip, 0.65 push-up, 0 machine. */
  bodyweightFactor: number;
  /** Bottom and top of the rep or second range this lift works in. Null means
      no progression target: the log screen simply says nothing. */
  targetLow: number | null;
  targetHigh: number | null;
  /** What to add when the top of the range is earned twice. */
  incrementKg: number;
  /** Seconds of rest to aim for after a set of this. 0 means no alert. */
  restTargetSeconds: number;
  /** Soft delete. Hides from the picker, keeps every past set. */
  archived: boolean;
  createdAt: Date;
};

export type Slot = {
  order: number;
  label: string;
  kind: "work" | "rest";
  category: Category | null;
};

export type Program = {
  id: string;
  name: string;
  slots: Slot[];
  startDate: Date;
  endDate: Date | null;
  targetCycles: number | null;
  status: "active" | "finished";
};

export type Session = {
  id: string;
  programId: string;
  cycleNumber: number;
  slotOrder: number;
  /** Frozen label. Renaming a slot must not rewrite history. */
  slotLabelSnap: string;
  date: Date;
  bodyweightKg: number;
  note: string;
  status: "done" | "skipped";
  /** When Done was tapped. Null means the log screen still owns Today. */
  finishedAt: Date | null;
};

export type SetEntry = {
  id: string;
  sessionId: string;
  exerciseId: string;
  order: number;
  /** One of reps or seconds, never both. */
  reps: number | null;
  seconds: number | null;
  /** Can be negative. That is how band assistance is recorded. */
  addedKg: number;
  rpe: number | null;
  /** Warm-ups are excluded from volume. */
  isWarmup: boolean;
  note: string;
};

/**
 * One row per account, keyed on the user id in Postgres. The old singleton
 * `id: "settings"` field is gone: the row is found by who is signed in.
 */
export type Settings = {
  unit: "kg";
  lastBackupAt: Date | null;
  backupNagDays: number;
};

/** PLAN.md section 3. The starting loop for a new program. Editable after. */
export const DEFAULT_SLOTS: Slot[] = [
  { order: 1, label: "Day 1", kind: "work", category: "pull" },
  { order: 2, label: "Day 2", kind: "rest", category: null },
  { order: 3, label: "Day 3", kind: "work", category: "push" },
  { order: 4, label: "Day 4", kind: "work", category: "legs" },
  { order: 5, label: "Day 5", kind: "rest", category: null },
];

export const CATEGORIES: Category[] = ["pull", "push", "legs", "core", "other"];

export const CATEGORY_LABEL: Record<Category, string> = {
  pull: "Pull",
  push: "Push",
  legs: "Legs",
  core: "Core",
  other: "Other",
};
