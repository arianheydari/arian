# Arian — Five Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the log a voice — it should tell me what to lift, time my rest, and say honestly how much of my gain was real — and put a fast test floor under the maths that every one of those answers is built on.

**Architecture:** Every new number is a **pure function in `src/lib/`**, unit-tested, with the screen doing nothing but arranging it. Two features need per-exercise configuration, so they share **one** migration adding four columns to `exercises` and **one** plumbing pass through `database.types.ts` → `rows.ts` → `types.ts` → `queries.ts` → `exercises/page.tsx`. No new database reads are added anywhere: the progression target reuses history that `records.ts` already fetches and discards, and the body-vs-plate split is arithmetic on rows `buildReport` already holds.

**Tech Stack:** Next.js 16.3.4 (App Router), React 19.2.8, TypeScript 5, Tailwind v4, Supabase (browser-only client), `node:test` + `tsx` for unit tests. Windows 11, PowerShell.

**Spec:** [`PLAN.md`](PLAN.md) (the original build plan — sections 4, 5, 6, 8 and 12 are load-bearing here), [`SUPABASE.md`](SUPABASE.md) (storage and offline reality), [`README.md`](README.md) (the IRON design law), [`AGENTS.md`](AGENTS.md).

---

## Global Constraints

Every task's requirements implicitly include this section.

- **This is a modified Next.js.** Read the relevant guide in `node_modules/next/dist/docs/` before writing any Next-specific code (manifest, metadata, service worker registration). APIs may differ from training data. — `AGENTS.md`
- **Browser-only Supabase.** No server components, no route handlers, no proxy. — `SUPABASE.md` section 7
- **Colour means weight. Nothing else.** No new accent colour may be introduced. Plate colours (`--color-plate-*`) mean plate weights only. — `globals.css:11`, `README.md`
- **Gold (`--color-record`, `#ffc233`) is the record and nothing else is allowed to wear it.** — `globals.css:55-57`
- **Chalk (`--color-accent`) means "touch me".** Do not paint non-interactive text with it. — `globals.css:19-22`
- **State colours are text only, never a bar.** — `globals.css:48`
- **`.num` for inline figures; `.stamp` is reserved for titles and hero numbers.** — `globals.css:163-170`
- **Kilograms only. Dark only.** — `PLAN.md` section 2
- **History is immutable.** Exercises are archived, never deleted. Slot labels are snapshotted. — `types.ts:1-10`
- **No AI coach, no auto-generated programs.** A deterministic, user-configured rule is neither. — `PLAN.md` section 12
- **Read budgets in `scripts/verify-reads.mjs:30-35` must not be raised.** They are:

  ```js
  "open the log screen": 14,      // measured 12
  "one tap on + bodyweight": 8,   // measured 6
  "five fast taps": 36,           // measured 30
  "open the report": 8,           // measured 6
  ```

  Raising a budget to make a feature fit is a plan failure. Re-run `npm run verify:reads` after Tasks 4, 6 and 7.
- **Commit message style — match the repo, do not use Conventional Commits.** Existing subjects are sentence-case, imperative and descriptive with no `feat:`/`fix:` prefix: *"Stop a tap on plus costing thirty-six round trips"*, *"Put the focus ring on the field, not on the input inside it"*. Every commit ends with:

  ```
  Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
  ```

- **`AGENTS.md` is rewritten by `next dev`.** If it shows up dirty, commit it with the work rather than reverting it.
- **Deployment is the user's.** Never push, deploy, or open a tunnel.

---

## Decisions already taken

Recorded so they are not re-litigated mid-execution.

| # | Decision | Rationale |
|---|---|---|
| D1 | **Retire the 7 dead `verify:*` scripts.** | They hard-exit `BLOCKED … drives IndexedDB`. Verified dead: `verify-backup`, `verify-cycle`, `verify-exercises`, `verify-logging`, `verify-polish`, `verify-print`, `verify-report`. Only `verify-offline` and `verify-reads` run. Unit tests replace their maths coverage in one second instead of a browser. |
| D2 | **Fix `platesFor` so the bar never overstates.** | Verified by running it: `platesFor(2)` returns `[1.25, 1.25]` = 2.5 kg drawn for 2 kg logged. `platesFor(1)` returns `[1.25]`. This breaks the README's core promise *"Read the bar, know the loadout, never read a digit."* |
| D3 | **Progression uses stored per-exercise config, not inference.** | Deriving a rep range from history is opaque and occasionally wrong — closer in spirit to the auto-programming `PLAN.md` section 12 forbids. Two explicit numbers are honest. |
| D4 | **The body-vs-plate split ships on the Report only, and only for rep-based exercises.** | Bodyweight cannot change *within* a session (`sessions.bodyweight_kg` is one value per session), so Today and History have nothing to split. For holds the unit is `kg·s`, which communicates nothing in this sentence. |
| D5 | **The progression target may cross zero** (`−1.25 + 2.5` becomes `+1.25`). | Band assistance and added weight are one continuum. Snapping to 0 would stall progress at exactly the moment the user stops needing the band. |
| D6 | **No Web Push.** The rest alert is client-side only. | Push needs a server to hold the VAPID key and fire at `t+90s`. This app has no server components and no route handlers by design. Disproportionate for a 90-second timer. |

---

## File Structure

**New files**

| File | Responsibility |
|---|---|
| `src/lib/load.test.ts` | Locks `totalLoad`, `e1rm`, `holdScore`, `setScore`, `platesFor`, `formatLoadout`, `splitGain`. |
| `src/lib/cycle.test.ts` | Locks loop position, cycle counting and consistency. |
| `src/lib/records.test.ts` | Locks the PR-climbing rule. |
| `src/lib/progression.test.ts` | Locks the double-progression rule. |
| `src/lib/progression.ts` | Pure. `nextTarget()` and `formatTarget()`. No database, no React. Sibling of `load.ts`. |
| `src/lib/rest.ts` | The alert channels: WebAudio beep, vibrate, notification, wake lock. Non-UI, so it does not live in the component. |
| `supabase/migrations/002_exercise_config.sql` | The four new `exercises` columns, for the live database. |

**Modified files**

| File | Change |
|---|---|
| `package.json` | `tsx` devDependency; `test` script; remove 7 dead `verify:*` scripts. |
| `src/lib/load.ts` | Fix `platesFor`; add pure `splitGain()`. |
| `src/lib/records.ts` | `export` `scoreRows` (one word) so the PR rule is testable. |
| `src/lib/report.ts` | `LadderPoint.bodyweightKg`; `ExerciseSeries.split`. |
| `src/lib/date.ts` | Signed clock formatter for the countdown and overrun. |
| `src/lib/types.ts`, `src/lib/rows.ts`, `src/lib/database.types.ts`, `src/lib/queries.ts` | The four new `Exercise` fields, end to end. |
| `supabase/schema.sql` | The same four columns, so a fresh install matches. |
| `src/app/exercises/page.tsx` | Editor controls for the four new fields. |
| `src/components/SessionLog.tsx` | Target block in the set sheet; rest timer rebuilt. |
| `src/components/charts/StrengthLadder.tsx` | The split clause in `note()`, and two table columns. |
| `src/app/settings/page.tsx` | Notification permission button, sound toggle, honest copy. |
| `src/app/kit/page.tsx` | The rest timer in both states. |
| `README.md`, `PLAN.md`, `src/app/globals.css` | Accuracy pass. |

**Deleted files:** the 7 blocked `scripts/verify-*.mjs` (D1).

---

## Task order and dependencies

```
Task 1  Test harness + lock the maths        <- no dependencies
Task 2  Fix the plate overstatement          <- needs Task 1
Task 3  Retire dead scripts + docs pass      <- independent, can run any time
Task 4  Body-vs-plate split                  <- needs Task 1
Task 5  One migration: four exercise columns <- no dependencies
Task 6  Progression rule + target on screen  <- needs Tasks 1 and 5
Task 7  Rest timer                           <- needs Task 5
```

Cheapest and safest first. Task 7 is last because it is the only one with unknowns a device test can overturn.

---

### Task 1: Test harness and the maths floor

Nothing currently tests any of this app's arithmetic. Seven of nine `verify:*` scripts exit immediately, and the two that run check HTTP status codes and PostgREST call counts, not numbers. This task builds the floor everything else stands on.

**Files:**
- Modify: `package.json` (devDependency + one script)
- Modify: `src/lib/records.ts:79` (add `export` to `scoreRows`)
- Create: `src/lib/load.test.ts`
- Create: `src/lib/cycle.test.ts`
- Create: `src/lib/records.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `npm test` runs every `*.test.ts` under the repo. `scoreRows(rows: WorkingSetRow[], exercises: Exercise[]): Map<string, ScoredSet[]>` becomes importable.

**Why `node:test` + `tsx` and not vitest.** `tsx` reads the existing `tsconfig.json` automatically, so the `@/*` alias at `tsconfig.json:21-23` works with zero config. Node's own `--test` discovery already matches `**/*.test.ts` recursively, so no glob argument is needed — which also sidesteps PowerShell's lack of glob expansion. One devDependency, no config file. Vitest would win only if DOM or component testing were wanted, which it is not.

- [ ] **Step 1: Install the runner**

```bash
npm install -D tsx
```

- [ ] **Step 2: Add the test script**

In `package.json`, add to `"scripts"`, directly after `"lint": "eslint",`:

```json
    "test": "node --import tsx --test",
```

- [ ] **Step 3: Write the failing test for the maths**

Create `src/lib/load.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  e1rm,
  formatLoadout,
  holdScore,
  platesFor,
  setScore,
  totalLoad,
} from "./load";
import type { Exercise, SetEntry } from "./types";

/* A set and an exercise, shaped just enough for the functions under test. */
const set = (over: Partial<SetEntry> = {}) =>
  ({ reps: null, seconds: null, addedKg: 0, ...over }) as SetEntry;
const ex = (over: Partial<Exercise> = {}) =>
  ({ measure: "reps", bodyweightFactor: 1, ...over }) as Exercise;

test("totalLoad is body times factor, plus the plate", () => {
  assert.equal(totalLoad(80, 1.0, 20), 100);
  assert.equal(totalLoad(80, 0.65, 0), 52);
  assert.equal(totalLoad(80, 0, 15), 15);
});

test("totalLoad takes a band off the body", () => {
  assert.equal(totalLoad(80, 1.0, -15), 65);
});

test("e1rm is Epley, rounded to one decimal", () => {
  assert.equal(e1rm(90, 5), 105);
  assert.equal(e1rm(100, 5), 116.7);
  assert.equal(e1rm(110, 5), 128.3);
});

test("holdScore is load times seconds", () => {
  assert.equal(holdScore(52, 40), 2080);
});

test("setScore refuses a half-filled row", () => {
  assert.equal(setScore(set({ addedKg: 10 }), ex(), 80), null);
});

test("setScore branches on the exercise, not on which field is filled", () => {
  const stray = set({ reps: 5, seconds: 999, addedKg: 0 });
  assert.equal(setScore(stray, ex({ measure: "seconds" }), 80), holdScore(80, 999));
  assert.equal(setScore(stray, ex({ measure: "reps" }), 80), e1rm(80, 5));
});

test("a band-assisted set still scores, and scores lower than bodyweight alone", () => {
  const assisted = setScore(set({ reps: 5, addedKg: -15 }), ex(), 80);
  const bare = setScore(set({ reps: 5, addedKg: 0 }), ex(), 80);
  assert.equal(assisted, 75.8);
  assert.ok(assisted !== null && bare !== null && assisted < bare);
});

test("platesFor draws nothing for zero or a band", () => {
  assert.deepEqual(platesFor(0), []);
  assert.deepEqual(platesFor(-15), []);
});

test("platesFor is greedy, heaviest first", () => {
  assert.deepEqual(platesFor(47.5), [25, 20, 2.5]);
  assert.deepEqual(platesFor(3.75), [2.5, 1.25]);
});

test("platesFor absorbs float dust into a whole plate", () => {
  assert.deepEqual(platesFor(24.9999999995), [25]);
});

test("formatLoadout writes the loadout the way you would say it", () => {
  assert.equal(formatLoadout(0), "");
  assert.equal(formatLoadout(47.5), "25 + 20 + 2.5");
});
```

- [ ] **Step 4: Run it and watch it pass**

```bash
npm test
```

Expected: all of `load.test.ts` PASSES. These lock behaviour that is already correct. The plate *bug* is deliberately not asserted here — that is Task 2, which starts from a failing test.

- [ ] **Step 5: Write the cycle tests**

Create `src/lib/cycle.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, consistency, cyclesCompleted, nextUp, positionForSlot, workSlots } from "./cycle";
import { DEFAULT_SLOTS } from "./types";
import type { Session, Slot } from "./types";

/* DEFAULT_SLOTS: work at order 1, 3, 4; rest at 2 and 5. */
const done = (cycleNumber: number, slotOrder: number, iso: string) =>
  ({ cycleNumber, slotOrder, date: new Date(iso), status: "done" }) as Session;

test("workSlots drops the rest days and sorts by order", () => {
  const jumbled: Slot[] = [
    { order: 3, label: "c", kind: "work", category: "push" },
    { order: 1, label: "a", kind: "work", category: "pull" },
    { order: 2, label: "b", kind: "rest", category: null },
  ];
  assert.deepEqual(
    workSlots(jumbled).map((s) => s.order),
    [1, 3],
  );
});

test("advance from nothing starts at cycle 1, slot 1", () => {
  assert.deepEqual(advance(DEFAULT_SLOTS, null), { cycleNumber: 1, slotOrder: 1 });
});

test("advance past the last work slot wraps to the next cycle", () => {
  assert.deepEqual(advance(DEFAULT_SLOTS, { cycleNumber: 1, slotOrder: 4 }), {
    cycleNumber: 2,
    slotOrder: 1,
  });
});

test("the loop ignores the calendar: day 1 of cycle 2 lands on any weekday", () => {
  const tuesday = nextUp(DEFAULT_SLOTS, [done(1, 4, "2026-06-02")]);
  const saturday = nextUp(DEFAULT_SLOTS, [done(1, 4, "2026-06-06")]);
  assert.equal(tuesday?.cycleNumber, 2);
  assert.equal(tuesday?.slotOrder, 1);
  assert.deepEqual(
    { c: tuesday?.cycleNumber, s: tuesday?.slotOrder },
    { c: saturday?.cycleNumber, s: saturday?.slotOrder },
  );
});

test("positionForSlot wraps to the next cycle when the slot is behind us", () => {
  const logged = [done(1, 1, "2026-06-01")];
  assert.deepEqual(positionForSlot(DEFAULT_SLOTS, logged, 1), {
    cycleNumber: 2,
    slotOrder: 1,
  });
});

test("cyclesCompleted counts finished laps, not started ones", () => {
  assert.equal(cyclesCompleted([]), 0);
  const seven = [
    done(1, 1, "2026-06-01"),
    done(1, 3, "2026-06-03"),
    done(1, 4, "2026-06-04"),
    done(2, 1, "2026-06-08"),
    done(2, 3, "2026-06-10"),
    done(2, 4, "2026-06-11"),
    done(3, 1, "2026-06-13"),
  ];
  assert.equal(cyclesCompleted(seven), 2);
});

test("consistency is real days a lap against planned days a lap", () => {
  const seven = [
    done(1, 1, "2026-06-01"),
    done(1, 3, "2026-06-03"),
    done(1, 4, "2026-06-04"),
    done(2, 1, "2026-06-08"),
    done(2, 3, "2026-06-10"),
    done(2, 4, "2026-06-11"),
    done(3, 1, "2026-06-13"),
  ];
  const pace = consistency(DEFAULT_SLOTS, seven);
  assert.equal(pace?.planned, 5);
  assert.equal(pace?.avgDaysPerCycle, 6);
  assert.equal(pace?.cycles, 2);
});

test("consistency says nothing until a lap is finished", () => {
  assert.equal(consistency(DEFAULT_SLOTS, []), null);
  assert.equal(consistency(DEFAULT_SLOTS, [done(1, 1, "2026-06-01")]), null);
});
```

- [ ] **Step 6: Run the cycle tests**

```bash
npm test
```

Expected: PASS. If `consistency` returns a shape with different key names than `planned` / `avgDaysPerCycle` / `cycles`, read `src/lib/cycle.ts:95` and correct the assertions to the real field names — do not change `cycle.ts`.

- [ ] **Step 7: Export `scoreRows`**

In `src/lib/records.ts:79`, change:

```ts
function scoreRows(rows: WorkingSetRow[], exercises: Exercise[]) {
```

to:

```ts
export function scoreRows(rows: WorkingSetRow[], exercises: Exercise[]) {
```

Change nothing else in the file. This is the real production scoring path, so testing it tests what ships.

- [ ] **Step 8: Write the PR rule tests**

Create `src/lib/records.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreRows } from "./records";
import type { Exercise } from "./types";

/* scoreRows takes PostgREST rows with the session embedded. Only the fields it
   actually reads are filled in here. */
const exercise = { id: "e1", measure: "reps", bodyweightFactor: 1 } as Exercise;

const row = (id: string, order: number, addedKg: number, iso: string) =>
  ({
    id,
    session_id: "s" + order,
    exercise_id: "e1",
    order,
    reps: 5,
    seconds: null,
    added_kg: addedKg,
    rpe: null,
    is_warmup: false,
    note: "",
    sessions: {
      id: "s" + order,
      program_id: "p1",
      cycle_number: 1,
      slot_order: order,
      slot_label_snap: "Pull",
      date: iso,
      bodyweight_kg: 80,
      note: "",
      status: "done",
      finished_at: null,
    },
  }) as never;

const flags = (rows: unknown[]) =>
  (scoreRows(rows as never[], [exercise]).get("e1") ?? []).map((s) => s.isPr);

test("the first working set of an exercise is a record", () => {
  assert.deepEqual(flags([row("a", 1, 0, "2026-06-01")]), [true]);
});

test("a record only ever climbs", () => {
  const rows = [
    row("a", 1, 20, "2026-06-01"),
    row("b", 2, 10, "2026-06-02"),
    row("c", 3, 30, "2026-06-03"),
  ];
  assert.deepEqual(flags(rows), [true, false, true]);
});

test("an equal score does not re-set the bar", () => {
  const rows = [row("a", 1, 20, "2026-06-01"), row("b", 2, 20, "2026-06-02")];
  assert.deepEqual(flags(rows), [true, false]);
});
```

- [ ] **Step 9: Run everything**

```bash
npm test
```

Expected: PASS. If a row field name is wrong, read `src/lib/rows.ts:66-140` for the real column names and fix the fixture — do not change `records.ts`.

**Known coverage gap, recorded on purpose:** the rule *"warm-ups never count"* is enforced by the query filter at `records.ts:71` (`.eq("is_warmup", false)`), not inside `scoreRows`. It cannot be unit-tested without a Supabase mock, which is out of scope here. Do not fake it with a test that passes `is_warmup: true` rows — `scoreRows` would score them, and the test would assert the opposite of the truth.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json src/lib/load.test.ts src/lib/cycle.test.ts src/lib/records.test.ts src/lib/records.ts
git commit -m "Put a one-second test under the arithmetic the whole app trusts

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 2: Stop the load bar overstating the plate

`platesFor` ends with an unconditional `out.push(1.25)` for any leftover, so `platesFor(2)` returns `[1.25, 1.25]` — the bar draws 2.5 kg for a 2 kg set. Verified by running it. This contradicts the README: *"Read the bar, know the loadout, never read a digit."*

**Files:**
- Modify: `src/lib/load.ts:63-77`
- Test: `src/lib/load.test.ts`

**Interfaces:**
- Consumes: `platesFor(addedKg: number): Plate[]` from Task 1.
- Produces: same signature. The returned plates now never sum to more than `addedKg`.

- [ ] **Step 1: Write the failing test**

Append to `src/lib/load.test.ts`:

```ts
test("platesFor never draws more weight than was logged", () => {
  for (const kg of [1, 2, 6, 13.75, 47.5, 101]) {
    const sum = platesFor(kg).reduce((a, b) => a + b, 0);
    assert.ok(sum <= kg + 1e-9, `${kg} kg drew ${sum} kg of plates`);
  }
});

test("platesFor leaves a sub-plate remainder undrawn rather than rounding it up", () => {
  assert.deepEqual(platesFor(1), []);
  assert.deepEqual(platesFor(2), [1.25]);
});
```

- [ ] **Step 2: Run it and watch it fail**

```bash
npm test
```

Expected: FAIL — `1 kg drew 1.25 kg of plates`, and `platesFor(2)` returns `[1.25, 1.25]`.

- [ ] **Step 3: Delete the rounding-up push**

In `src/lib/load.ts`, replace the tail of `platesFor` (currently lines 74-77):

```ts
  if (left > 1e-9) out.push(1.25);
  return out;
}
```

with:

```ts
  // Whatever is left is smaller than the smallest plate, or the loop guard
  // above stopped early. Either way it is not a plate you could hang, so it is
  // not drawn. The bar must never claim more weight than was logged.
  return out;
}
```

- [ ] **Step 4: Run the tests**

```bash
npm test
```

Expected: PASS, including every plate test from Task 1 (`platesFor(47.5)`, `platesFor(3.75)` and `platesFor(24.9999999995)` are all exact multiples and are unaffected).

- [ ] **Step 5: Check it on screen**

```bash
npm run dev
```

Open `http://localhost:3000/kit` and confirm the `LoadBar` samples still render. A set logged at a non-multiple of 1.25 kg now draws slightly less plate than before, which is the point. The total-load digit next to the bar is unchanged — it never came from `platesFor`.

- [ ] **Step 6: Commit**

```bash
git add src/lib/load.ts src/lib/load.test.ts
git commit -m "Stop the load bar drawing a plate that is not on the belt

platesFor rounded any leftover up to a whole 1.25, so two kilos of added
weight drew two and a half kilos of plate. The bar is supposed to be the
loadout, so it now leaves a sub-plate remainder undrawn.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 3: Retire the dead scripts and make the docs true

Seven `verify:*` scripts exit immediately with `BLOCKED … drives IndexedDB`. `package.json` still advertises them and the README still lists them as if they work. Four documentation statements are also wrong.

**Files:**
- Delete: `scripts/verify-backup.mjs`, `scripts/verify-cycle.mjs`, `scripts/verify-exercises.mjs`, `scripts/verify-logging.mjs`, `scripts/verify-polish.mjs`, `scripts/verify-print.mjs`, `scripts/verify-report.mjs`
- Modify: `package.json`, `README.md`, `PLAN.md`, `src/app/globals.css`

**Interfaces:**
- Consumes: `npm test` from Task 1 (it is what replaces the deleted coverage).
- Produces: nothing other tasks depend on.

- [ ] **Step 1: Confirm each script is actually dead before deleting it**

```bash
for f in scripts/verify-*.mjs; do printf "%-30s " "$f"; grep -m1 -o "BLOCKED[^\"]*" "$f" || echo "-- RUNS, DO NOT DELETE --"; done
```

Expected: exactly seven `BLOCKED` lines, and `verify-offline.mjs` plus `verify-reads.mjs` marked `RUNS`. If any other script says `RUNS`, stop and do not delete it.

- [ ] **Step 2: Delete the seven**

```bash
git rm scripts/verify-backup.mjs scripts/verify-cycle.mjs scripts/verify-exercises.mjs scripts/verify-logging.mjs scripts/verify-polish.mjs scripts/verify-print.mjs scripts/verify-report.mjs
```

- [ ] **Step 3: Remove their npm scripts**

In `package.json`, delete these seven lines from `"scripts"`:

```json
    "verify:exercises": "node scripts/verify-exercises.mjs",
    "verify:cycle": "node scripts/verify-cycle.mjs",
    "verify:logging": "node scripts/verify-logging.mjs",
    "verify:backup": "node scripts/verify-backup.mjs",
    "verify:report": "node scripts/verify-report.mjs",
    "verify:print": "node scripts/verify-print.mjs",
    "verify:polish": "node scripts/verify-polish.mjs",
```

Keep `verify:offline`, `verify:reads`, `icons`, `dev:phone` and the `test` script from Task 1.

- [ ] **Step 4: Fix the font names in the README**

In `README.md`, replace lines 66-68:

```markdown
Numbers are set in **Martian Mono**, which looks like a number stamped into a
plate; it is spent only on titles and figures. Everything read as language is
**Instrument Sans**, whose tabular figures keep the log columns lined up.
```

with:

```markdown
Numbers are set in **Clash Display**, which looks like a number stamped into a
plate; it is spent only on titles and figures. Everything read as language is
**Switzer**, whose tabular figures keep the log columns lined up.
```

- [ ] **Step 5: Fix the stale comment in the stylesheet**

In `src/app/globals.css` around line 160, replace `Instrument Sans` with `Switzer` inside the tabular-figures comment. Change only that word.

- [ ] **Step 6: Fix the two wrong lines in PLAN.md**

`PLAN.md:322` — replace `Martian Mono numbers` with `Clash Display numbers`.

`PLAN.md:682` — the line `- No dark mode` sits in section 12 "Deliberately not building" and directly contradicts `PLAN.md:35` (*"Dark only — IRON. No light mode."*) and the whole IRON redesign. Replace it with:

```markdown
- No light mode. IRON is dark only — see section 2.
```

- [ ] **Step 7: Rewrite the README's verification section**

In `README.md`, replace the whole `## Verification scripts` block (from the heading down to the `verify:reads` paragraph) with everything between the outer fences below:

````markdown
## Tests

The arithmetic — total load, e1RM, hold score, plate decomposition, cycle
position, consistency, the personal-record rule — is unit-tested and runs in
about a second, with no browser and no account:

```bash
npm test
```

Two headless-browser scripts remain. They need `npm run dev` already running and
Chrome installed at the path hardcoded at the top of each file.

```bash
npm run verify:offline   # the shell still renders with no connection
npm run verify:reads     # how many database calls each screen and each tap costs
npm run icons            # regenerate PWA icons from src/app/icon.svg
```

`verify:reads` answers every database call itself from a fixture, so it touches
no account and needs only `.env.local` to exist. It counts the calls each screen
makes and holds them to a budget, because with the log in Supabase the thing
that decides whether the app feels quick is how many round trips one tap costs.

The seven sprint scripts that drove IndexedDB were retired when the log moved to
Supabase. They had been exiting with `BLOCKED` since that migration; `npm test`
covers their arithmetic properly and far faster.
````

- [ ] **Step 8: Check nothing else points at a deleted script**

```bash
grep -rn "verify:exercises\|verify:cycle\|verify:logging\|verify:backup\|verify:report\|verify:print\|verify:polish" --include=*.md --include=*.json --include=*.ts --include=*.tsx --include=*.mjs . | grep -v node_modules
```

Expected: no output, apart from historical mentions inside `PLAN.md`'s sprint checklists. Those describe what was done at the time and are history, so leave them.

- [ ] **Step 9: Prove the survivors still work**

```bash
npm test
npm run lint
```

Expected: tests PASS, lint clean.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "Retire the seven verify scripts that have been exiting BLOCKED since Supabase

They drove IndexedDB and have not run since the migration, while package.json
and the README both kept advertising them. npm test now covers their
arithmetic in a second. Also corrects the font names, which still said Martian
Mono and Instrument Sans, and the No dark mode line that contradicted IRON.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

**Left alone on purpose:** `PLAN.md:351-366`, `:500` and `:613` describe Dexie and `src/lib/db.ts` inside the Sprint 1-5 checklists. That file is gone, but those lines are a record of what was built at the time, not a claim about today. `SUPABASE.md`'s Dexie references are correct — it is the migration document.

---

### Task 4: Say how much of the gain was bodyweight

`report.ts:335` computes `deltaKg = last - first` on e1RM. Because load is body plus plate, that number rises when the user simply gets heavier. This task decomposes it.

**Files:**
- Modify: `src/lib/load.ts` (add `splitGain`)
- Modify: `src/lib/report.ts:41-49` (add `bodyweightKg` to `LadderPoint`), `:51-63` (add `split` to `ExerciseSeries`), `:302-312` and `:328-339`
- Modify: `src/components/charts/StrengthLadder.tsx:46-57` and `:169-179`
- Test: `src/lib/load.test.ts`

**Interfaces:**
- Consumes: `totalLoad`, `e1rm` from `load.ts`; `round1` from `report.ts`.
- Produces:
  ```ts
  export type Gain = { body: number; real: number };
  export function splitGain(
    from: { bodyweightKg: number; addedKg: number; reps: number },
    to: { bodyweightKg: number; addedKg: number; reps: number },
    factor: number,
  ): Gain | null;
  ```
  and `ExerciseSeries.split: Gain | null`.

**The maths, stated in full.** With `b` bodyweight, `f` bodyweightFactor, `a` addedKg, `r` reps, and `k = 1 + r/30`:

```
E  = (b·f + a) · k

ΔE = k₀·f·Δb  +  k₀·Δa  +  L₀·Δk  +  (f·Δb + Δa)·Δk
     └─ body ─┘  └plate┘   └reps─┘   └── interaction ──┘
```

The interaction term is real and has no unique owner. Rather than split it arbitrarily, define the counterfactual *"today's exact set, at my old bodyweight"*:

```
E_cf = (b₀·f + a₁) · k₁

body = E₁ − E_cf = f · Δb · k₁          ← what the extra body added
real = ΔE − body = E_cf − E₀            ← what I would have gained at my old weight
```

`real` is not a leftover — both of its endpoints are evaluated at the same bodyweight `b₀`, so the body factor is genuinely cancelled, not averaged. `body + real == ΔE` exactly. The convention being chosen is that bodyweight is pinned at its **old** value; the mirror convention would shift `body` by `f·Δb·Δr/60`, which is under the display precision unless `f·Δb·Δr > 6`.

**Worked example.** Pull-up, `f = 1`. Before: 80 kg body, +20 kg, 5 reps. After: 82.5 kg body, +22.5 kg, 5 reps.

```
E₀ = 100 × 7/6 = 116.7      E₁ = 105 × 7/6 = 122.5      ΔE = 5.8
body = 1 × 2.5 × 7/6 = 2.9        real = 5.8 − 2.9 = 2.9
```

**When it must stay silent** — return `null`:

| Condition | Why |
|---|---|
| `factor === 0` | A machine carries no bodyweight. `body` is identically 0. Printing "0 kg was bodyweight" implies a split was considered when there was nothing to split. |
| `exercise.measure === "seconds"` | The unit is `kg·s`, uninterpretable in this sentence, and the convention band is ~15% of the printed figure. (D4) |
| `Math.abs(Δb) < 1` | Below the noise floor. Two single-day weigh-ins swing ±1 kg on water alone. |
| either endpoint's `totalLoad <= 0` | Heavy band assistance can drive load to zero or below, where the sentence is nonsense. |
| fewer than 2 ladder points | Nothing to compare. |

- [ ] **Step 1: Write the failing test**

Append to `src/lib/load.test.ts`:

```ts
test("splitGain separates the body half from the lifting half, and they add up", () => {
  const got = splitGain(
    { bodyweightKg: 80, addedKg: 20, reps: 5 },
    { bodyweightKg: 82.5, addedKg: 22.5, reps: 5 },
    1,
  );
  assert.deepEqual(got, { body: 2.9, real: 2.9 });
  assert.equal(
    Math.round((got!.body + got!.real) * 10) / 10,
    Math.round((e1rm(105, 5) - e1rm(100, 5)) * 10) / 10,
  );
});

test("splitGain says nothing when the body cannot be the cause", () => {
  const same = { bodyweightKg: 80, addedKg: 20, reps: 5 };
  // A machine carries no bodyweight.
  assert.equal(splitGain(same, { ...same, addedKg: 30 }, 0), null);
  // Half a kilo is water, not a change.
  assert.equal(splitGain(same, { ...same, bodyweightKg: 80.4 }, 1), null);
});

test("splitGain reads a lighter body as extra credit, not a penalty", () => {
  const got = splitGain(
    { bodyweightKg: 82, addedKg: 20, reps: 5 },
    { bodyweightKg: 80, addedKg: 25, reps: 5 },
    1,
  );
  assert.ok(got !== null);
  assert.ok(got.body < 0);
  assert.ok(got.real > 0);
});
```

Add `splitGain` to the import list at the top of the file.

- [ ] **Step 2: Run it and watch it fail**

```bash
npm test
```

Expected: FAIL with `splitGain is not a function` / a TypeScript resolution error.

- [ ] **Step 3: Implement `splitGain`**

Append to `src/lib/load.ts`:

```ts
/* ------------------------------------------------------- body versus plate */

export type Gain = { body: number; real: number };

/**
 * Split an e1RM improvement into the part the extra bodyweight carried and the
 * part that was the belt and the reps.
 *
 * e1RM is a product of load and an effort multiplier, and both move, so the
 * change has an interaction term with no natural owner. Rather than divide it
 * arbitrarily, `body` is measured against a counterfactual — today's exact set
 * at the old bodyweight — and `real` is what is left. Both of `real`'s
 * endpoints then sit at the same bodyweight, so the body is genuinely
 * cancelled out of it rather than averaged away, and the two always sum to the
 * true delta.
 *
 * The convention: bodyweight is pinned at its OLD value. Pinning it at the new
 * value instead would move `body` by f·Δb·Δr/60, which is below the printed
 * precision unless the reps moved a long way at the same time.
 *
 * Null means the question does not apply — see the guards below.
 */
export function splitGain(
  from: { bodyweightKg: number; addedKg: number; reps: number },
  to: { bodyweightKg: number; addedKg: number; reps: number },
  factor: number,
): Gain | null {
  // No bodyweight in the lift, so none of the gain can be bodyweight.
  if (factor <= 0) return null;

  const deltaBody = to.bodyweightKg - from.bodyweightKg;
  // Two weigh-ins a month apart swing a kilo on water alone. Below that there
  // is no signal, only noise, and a confident sentence about noise is a lie.
  if (Math.abs(deltaBody) < 1) return null;

  const loadFrom = totalLoad(from.bodyweightKg, factor, from.addedKg);
  const loadTo = totalLoad(to.bodyweightKg, factor, to.addedKg);
  // Heavy band assistance can take the load to nothing. A share of a
  // non-positive score means nothing.
  if (loadFrom <= 0 || loadTo <= 0) return null;

  const delta = e1rm(loadTo, to.reps) - e1rm(loadFrom, from.reps);
  const body = Math.round(factor * deltaBody * (1 + to.reps / 30) * 10) / 10;
  // `real` by subtraction, so the two halves always add up to what is printed
  // above them. A split whose parts disagree with its total is worse than none.
  const real = Math.round((delta - body) * 10) / 10;
  return { body, real };
}
```

- [ ] **Step 4: Run the tests**

```bash
npm test
```

Expected: PASS.

- [ ] **Step 5: Carry bodyweight and reps onto the ladder point**

In `src/lib/report.ts`, extend `LadderPoint` (lines 41-49) with two fields:

```ts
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
```

Then in the `byIndex.set(index, { … })` block at lines 302-310, add the three values — all three are already in hand on `row`:

```ts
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
```

- [ ] **Step 6: Compute the split next to the delta**

In `src/lib/report.ts`, add to `ExerciseSeries` (lines 51-63):

```ts
  /** Null when the question does not apply. See splitGain in load.ts. */
  split: Gain | null;
```

Import it: add `type Gain, splitGain` to the existing `./load` import at line 4.

Then in the `series.push({ … })` block, after `deltaPct` (line 337):

```ts
      split:
        exercise.measure === "reps" && ladder.length > 1
          ? splitGain(
              ladder[0],
              ladder[ladder.length - 1],
              exercise.bodyweightFactor,
            )
          : null,
```

- [ ] **Step 7: Say it on the chart**

In `src/components/charts/StrengthLadder.tsx`, extend `note()` (lines 169-179). Keep the existing sentence and append the split clause:

```tsx
  const note = () => {
    if (!picked) return undefined;
    if (picked.points.length < 2) {
      return "One session so far.";
    }
    const pct = picked.deltaPct === null ? "" : ` (${picked.deltaPct > 0 ? "+" : "−"}${Math.abs(picked.deltaPct)}%)`;
    const head = `${formatScore(picked.first, picked.exercise.measure)} to ${formatScore(
      picked.last,
      picked.exercise.measure,
    )}${pct}. That is ${formatDelta(picked.deltaKg, picked.exercise.measure === "seconds" ? "kg·s" : "kg")} on total load.`;

    const s = picked.split;
    if (!s) return head;
    // The body kilos are not fake load — they are mass actually carried. Naming
    // them for what they are, rather than as the part that was not real, is the
    // difference between an honest number and a discouraging one.
    if (s.real < 0) {
      return `${head} But ${Math.abs(s.body)} kg of body went on underneath it: at my old weight this set scores ${Math.abs(s.real)} kg less than the first one.`;
    }
    if (s.body < 0) {
      return `${head} And on a body ${Math.abs(s.body)} kg lighter, so all of it is the belt and the reps.`;
    }
    return `${head} ${s.body} kg of that is bodyweight I now carry; ${s.real} kg is the belt and the reps.`;
  };
```

- [ ] **Step 8: Print it too**

`Figure` requires every drawn value to also be printed. In the same file, extend `table` (lines 46-57) so the ladder table carries the numbers behind the sentence — add `"Added"` to `head` after `"Body only"`, and `p.addedKg` to each row in the same position.

- [ ] **Step 9: Prove no read was added**

```bash
npm run dev
```

then in a second terminal:

```bash
npm run verify:reads
```

Expected: `open the report` still measures 6, against a budget of 8. Every value the split uses was already fetched by `buildReport`. If the number moved, something started re-querying — find it before committing.

- [ ] **Step 10: Look at it**

Open `http://localhost:3000/report`, pick a program with at least two sessions at different bodyweights, and read the Strength Ladder caption. If your log has no bodyweight variation the sentence correctly stays silent — that is the `|Δb| < 1` guard, not a bug.

- [ ] **Step 11: Commit**

```bash
git add src/lib/load.ts src/lib/load.test.ts src/lib/report.ts src/components/charts/StrengthLadder.tsx
git commit -m "Say how much of the e1RM gain was the body and how much was the belt

Load is body plus plate, so getting heavier raises e1RM without getting
stronger, and deltaKg could not tell the difference. The split measures the
body half against today's set at the old bodyweight, which leaves both ends of
the other half at the same weight, so the two always add up to the delta.
Silent for machines, for holds, and when the weigh-ins moved less than a kilo.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 5: One migration for both new features

Progression needs a rep range and an increment. The rest timer needs a target. All four are per-exercise constants edited outside the gym, so they go on `exercises` in one migration and one plumbing pass.

**Files:**
- Create: `supabase/migrations/002_exercise_config.sql`
- Modify: `supabase/schema.sql:15-25`, `src/lib/database.types.ts:26-55`, `src/lib/types.ts:15-26`, `src/lib/rows.ts:33-64`, `src/lib/queries.ts:62-65`, `src/app/exercises/page.tsx`
- Modify: `scripts/verify-reads.mjs` (fixture only)

**Interfaces:**
- Consumes: nothing.
- Produces: on `Exercise` —
  ```ts
  targetLow: number | null;      // null means no progression target
  targetHigh: number | null;
  incrementKg: number;           // default 2.5
  restTargetSeconds: number;     // default 90; 0 means count up only
  ```

**Why nullable for the range and not-null for the other two.** A null range means *"no target for this lift"*, which must be the behaviour for every existing exercise until the user opts in. The increment and the rest target always have a sensible default, so making them `not null` avoids a null branch in five files.

- [ ] **Step 1: Write the migration**

Create `supabase/migrations/002_exercise_config.sql`:

```sql
-- Per-exercise configuration for the progression target and the rest timer.
-- Both features read these on the log screen, where the exercise list is
-- already loaded, so neither costs a round trip.
--
-- target_low / target_high are nullable on purpose: null means this lift has
-- no target, which is what every existing row should mean until it is set by
-- hand. increment_kg and rest_target_seconds always have a sane default, so
-- they are not null and no caller has to branch.

alter table exercises
  add column if not exists target_low           integer,
  add column if not exists target_high          integer,
  add column if not exists increment_kg         real    not null default 2.5,
  add column if not exists rest_target_seconds  integer not null default 90;
```

- [ ] **Step 2: Run it against the live database**

Open the Supabase SQL editor and run the file. This is the user's project — ask before running anything against it, and never run it with a `service_role` key from this repo.

- [ ] **Step 3: Match `schema.sql` so a fresh install agrees**

In `supabase/schema.sql`, inside `create table exercises`, after `bodyweight_factor real not null,` (line 22):

```sql
  target_low          integer,
  target_high         integer,
  increment_kg        real    not null default 2.5,
  rest_target_seconds integer not null default 90,
```

The seed trigger at lines 115-135 needs no change — its inserts omit these columns and take the defaults.

- [ ] **Step 4: Teach TypeScript the columns**

In `src/lib/database.types.ts`, in the `exercises` block, add to `Row` (after `bodyweight_factor: number;`):

```ts
          target_low: number | null;
          target_high: number | null;
          increment_kg: number;
          rest_target_seconds: number;
```

to `Insert`:

```ts
          target_low?: number | null;
          target_high?: number | null;
          increment_kg?: number;
          rest_target_seconds?: number;
```

and the same four optional lines to `Update`.

- [ ] **Step 5: Add them to the app's own shape**

In `src/lib/types.ts`, in `Exercise`, after `bodyweightFactor` (line 22):

```ts
  /** Bottom and top of the rep or second range this lift works in. Null means
      no progression target: the log screen simply says nothing. */
  targetLow: number | null;
  targetHigh: number | null;
  /** What to add when the top of the range is earned twice. */
  incrementKg: number;
  /** Seconds of rest to aim for after a set of this. 0 means no alert. */
  restTargetSeconds: number;
```

- [ ] **Step 6: Map them both ways**

In `src/lib/rows.ts`, `exerciseFromRow` (lines 33-43) gains:

```ts
    targetLow: r.target_low,
    targetHigh: r.target_high,
    incrementKg: r.increment_kg ?? 2.5,
    restTargetSeconds: r.rest_target_seconds ?? 90,
```

`exerciseToRow` (lines 45-54) gains:

```ts
    target_low: e.targetLow ?? null,
    target_high: e.targetHigh ?? null,
    increment_kg: e.incrementKg ?? 2.5,
    rest_target_seconds: e.restTargetSeconds ?? 90,
```

`exercisePatch` (lines 56-64) gains:

```ts
  if (p.targetLow !== undefined) out.target_low = p.targetLow;
  if (p.targetHigh !== undefined) out.target_high = p.targetHigh;
  if (p.incrementKg !== undefined) out.increment_kg = p.incrementKg;
  if (p.restTargetSeconds !== undefined) out.rest_target_seconds = p.restTargetSeconds;
```

**The `??` in `exerciseFromRow` and `exerciseToRow` is not defensive noise.** `restoreBackup` (`backup.ts:229-233`) feeds objects parsed from a JSON file straight through `exerciseToRow`, whose parameter is typed `Omit<Exercise, "id">`. A backup written before this migration has no such keys, so at runtime those fields are `undefined` while TypeScript believes they are numbers. The coalesce is what stops a restore writing nulls into not-null columns.

- [ ] **Step 7: Let the editor save them**

In `src/lib/queries.ts:62-65`, widen the draft:

```ts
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
```

`addExercise` and `updateExercise` both go through `rows.ts` and need no edit.

- [ ] **Step 8: Add the controls**

In `src/app/exercises/page.tsx`:

`BLANK` (lines 29-34) gains:

```ts
  targetLow: null,
  targetHigh: null,
  incrementKg: 2.5,
  restTargetSeconds: 90,
```

`startEdit` (lines 65-74) must copy all four into the draft alongside the existing fields.

`meta()` (lines 37-44) gains the rest, so the list row says what is configured:

```ts
function meta(e: Exercise) {
  const unit = e.measure === "reps" ? "reps" : "seconds";
  const body =
    e.bodyweightFactor === 0
      ? "no bodyweight"
      : `body ×${e.bodyweightFactor.toFixed(2)}`;
  const range =
    e.targetLow !== null && e.targetHigh !== null
      ? ` · ${e.targetLow}–${e.targetHigh}`
      : "";
  return `${unit} · ${body}${range} · ${e.restTargetSeconds}s rest`;
}
```

Then in the edit sheet, immediately after the bodyweight-factor block (which ends at line 220), add:

```tsx
          <div className="flex flex-col gap-2">
            <div className="flex gap-3">
              <Stepper
                label="Target from"
                value={draft.targetLow ?? 0}
                step={1}
                min={0}
                suffix={draft.measure === "reps" ? "reps" : "s"}
                onChange={(targetLow) =>
                  setDraft({ ...draft, targetLow: targetLow || null })
                }
              />
              <Stepper
                label="to"
                value={draft.targetHigh ?? 0}
                step={1}
                min={0}
                suffix={draft.measure === "reps" ? "reps" : "s"}
                onChange={(targetHigh) =>
                  setDraft({ ...draft, targetHigh: targetHigh || null })
                }
              />
            </div>
            <p className="text-small text-ink-muted">
              The range this lift works in. Hit the top of it twice at the same
              weight and the log asks for more. Leave both at zero for no target.
            </p>
          </div>

          <Stepper
            label="Weight step"
            value={draft.incrementKg}
            step={1.25}
            min={0}
            suffix="kg"
            onChange={(incrementKg) => setDraft({ ...draft, incrementKg })}
          />

          <div className="flex flex-col gap-2">
            <Stepper
              label="Rest target"
              value={draft.restTargetSeconds}
              step={15}
              min={0}
              suffix="s"
              onChange={(restTargetSeconds) =>
                setDraft({ ...draft, restTargetSeconds })
              }
            />
            <p className="text-small text-ink-muted">
              Zero means the timer just counts up, with no alert.
            </p>
          </div>
```

- [ ] **Step 9: Update the read-budget fixture**

`scripts/verify-reads.mjs` answers every query from a fixture. Add the four columns to the stubbed `EXERCISES` rows around line 80-89 (`target_low: null, target_high: null, increment_kg: 2.5, rest_target_seconds: 90`). **Do not touch the budgets at lines 30-35.**

- [ ] **Step 10: Verify end to end**

```bash
npm run lint
npm test
npm run dev
```

Open `http://localhost:3000/exercises`, edit a lift, set a range and a rest target, save, reload the page, and confirm the values came back. Then in a second terminal:

```bash
npm run verify:reads
```

Expected: budgets unchanged.

- [ ] **Step 11: Back up and restore, because this is a schema change**

Open `http://localhost:3000/settings`, download a JSON backup, then restore it. Confirm the exercises come back with their new fields intact and no error. This is the step that proves the `??` coalesces in Step 6 are right.

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "Give an exercise a rep range, a weight step and a rest target

Four columns on exercises, in one migration, because the progression target and
the rest timer both want per-lift constants and the log screen already has the
exercise list in hand. Nullable range so every existing lift keeps saying
nothing until it is set by hand. The coalesces in rows.ts are what let an old
backup restore into the new not-null columns.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 6: Tell me what to lift

Today the set sheet says *"Last time: 6 reps · +20 kg"* and nothing else. The grey `ghost` placeholders at `SessionLog.tsx:625`, `:635` and `:646` are effectively invisible: `Stepper.tsx:54` seeds `draft` with the current value and `:76-78` keeps it in sync, so the input is never empty and an HTML placeholder never paints.

**Files:**
- Create: `src/lib/progression.ts`, `src/lib/progression.test.ts`
- Modify: `src/lib/records.ts:122-152` (return the map it already builds)
- Modify: `src/components/SessionLog.tsx:203-207` and `:613`

**Interfaces:**
- Consumes: `Exercise` with `targetLow`/`targetHigh`/`incrementKg` (Task 5); `ScoredSet` from `records.ts`.
- Produces:
  ```ts
  export type Target = { addedKg: number; effort: number };
  export function nextTarget(history: ScoredSet[], exercise: Exercise): Target | null;
  export function formatTarget(t: Target, exercise: Exercise): string;
  ```
  and `prSetIdsForSession` returns `{ prIds: Set<string>; byExercise: Map<string, ScoredSet[]> }`.

**The rule — double progression.** `effort` is reps or seconds, whichever the exercise measures. `step` is 1 for reps, 5 for seconds, matching the Steppers at `SessionLog.tsx:623` and `:632`. `S1` is the top set of the newest previous session, `S2` the one before that; top set means highest `addedKg`, tie-broken by highest effort — the same ordering `queries.ts:501-505` already uses.

```
if no config (targetLow or targetHigh is null)  -> no target
if no S1                                        -> no target
if effort(S1) >= high AND S2 exists
   AND S2.addedKg === S1.addedKg
   AND effort(S2) >= high                       -> { addedKg: S1.addedKg + inc, effort: low }
else if effort(S1) >= high                      -> { addedKg: S1.addedKg, effort: high }
else                          -> { addedKg: S1.addedKg, effort: min(high, effort(S1) + step) }
```

**Band assistance needs no branch.** Progress is always `addedKg + increment`: `−20` to `−17.5` is a lighter band, `+20` to `+22.5` is a heavier plate. Identical arithmetic, per `PLAN.md` section 4 (*"It is not a special case"*). Crossing zero is allowed — D5.

**Edge cases and what they do:** first ever set, no target (the sheet already says *"First time logging this one."*). Reps dropped: the third branch asks for last session plus one step, so it never re-demands a number just missed. Deload: `S1` carries the lower weight, so the target follows down and climbs from there. Just added weight: `S2.addedKg !== S1.addedKg`, so the jump cannot fire twice in a row.

- [ ] **Step 1: Write the failing test**

Create `src/lib/progression.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextTarget } from "./progression";
import type { ScoredSet } from "./records";
import type { Exercise } from "./types";

const pullup = {
  id: "e1",
  measure: "reps",
  bodyweightFactor: 1,
  targetLow: 5,
  targetHigh: 8,
  incrementKg: 2.5,
} as Exercise;

/* Oldest first, which is the order records.ts hands them over in. */
const hist = (...sets: Array<[string, number, number]>): ScoredSet[] =>
  sets.map(([sessionId, addedKg, reps], i) => ({
    set: { id: "s" + i, sessionId, addedKg, reps, seconds: null, order: 1 },
    session: { id: sessionId, date: new Date(2026, 5, i + 1) },
    exercise: pullup,
    score: 0,
    isPr: false,
  })) as never as ScoredSet[];

test("no range configured means no target", () => {
  assert.equal(nextTarget(hist(["a", 20, 8]), { ...pullup, targetHigh: null }), null);
});

test("no history means no target", () => {
  assert.equal(nextTarget([], pullup), null);
});

test("below the top of the range, ask for one more rep", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 6]), pullup), { addedKg: 20, effort: 7 });
});

test("first time at the top, ask for the top again at the same weight", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 6], ["b", 20, 8]), pullup), {
    addedKg: 20,
    effort: 8,
  });
});

test("twice at the top at the same weight earns the increment", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 8], ["b", 20, 8]), pullup), {
    addedKg: 22.5,
    effort: 5,
  });
});

test("the weight jump cannot fire twice in a row", () => {
  // Top of range at 20, then again at the new 22.5 -- the weights differ, so
  // this is one clean session at the new load, not a second earned jump.
  assert.deepEqual(nextTarget(hist(["a", 20, 8], ["b", 22.5, 8]), pullup), {
    addedKg: 22.5,
    effort: 8,
  });
});

test("a lighter band is progress, exactly like a heavier plate", () => {
  assert.deepEqual(nextTarget(hist(["a", -20, 8], ["b", -20, 8]), pullup), {
    addedKg: -17.5,
    effort: 5,
  });
});

test("a target may cross zero, because the band and the belt are one line", () => {
  assert.deepEqual(nextTarget(hist(["a", -1.25, 8], ["b", -1.25, 8]), pullup), {
    addedKg: 1.25,
    effort: 5,
  });
});

test("dropped reps are not punished with a repeat demand", () => {
  assert.deepEqual(nextTarget(hist(["a", 20, 8], ["b", 20, 5]), pullup), {
    addedKg: 20,
    effort: 6,
  });
});

test("holds step by five seconds, not by one", () => {
  const hold = { ...pullup, measure: "seconds", targetLow: 20, targetHigh: 45 } as Exercise;
  const held = [
    {
      set: { id: "x", sessionId: "a", addedKg: 0, reps: null, seconds: 30, order: 1 },
      session: { id: "a", date: new Date(2026, 5, 1) },
      exercise: hold,
      score: 0,
      isPr: false,
    },
  ] as never as ScoredSet[];
  assert.deepEqual(nextTarget(held, hold), { addedKg: 0, effort: 35 });
});
```

- [ ] **Step 2: Run it and watch it fail**

```bash
npm test
```

Expected: FAIL — `Cannot find module './progression'`.

- [ ] **Step 3: Write the rule**

Create `src/lib/progression.ts`:

```ts
import type { ScoredSet } from "./records";
import type { Exercise } from "./types";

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

/** Reps or seconds, whichever this lift is measured in. */
function effortOf(s: ScoredSet) {
  return s.set.seconds ?? s.set.reps ?? 0;
}

/**
 * The top set of each past session, newest session first.
 *
 * Top means heaviest, then hardest -- the same ordering the "Last time" line
 * already uses in queries.ts. Sessions are grouped by id rather than by date,
 * because two sessions can legally land on one day.
 */
function topSetPerSession(history: ScoredSet[]) {
  const best = new Map<string, ScoredSet>();
  for (const s of history) {
    const held = best.get(s.set.sessionId);
    if (
      !held ||
      s.set.addedKg > held.set.addedKg ||
      (s.set.addedKg === held.set.addedKg && effortOf(s) > effortOf(held))
    ) {
      best.set(s.set.sessionId, s);
    }
  }
  return [...best.values()].sort(
    (a, b) => b.session.date.getTime() - a.session.date.getTime(),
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
  if (low === null || high === null || high <= 0) return null;

  const sessions = topSetPerSession(history);
  const s1 = sessions[0];
  if (!s1) return null;
  const s2 = sessions[1];

  const step = exercise.measure === "seconds" ? 5 : 1;
  const e1 = effortOf(s1);

  if (e1 >= high) {
    // Twice at the top, at the same load, is the whole rule. The equal-weight
    // check is what stops the jump firing again on the session that follows it.
    if (s2 && s2.set.addedKg === s1.set.addedKg && effortOf(s2) >= high) {
      return { addedKg: s1.set.addedKg + exercise.incrementKg, effort: low };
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
```

- [ ] **Step 4: Run the tests**

```bash
npm test
```

Expected: PASS.

- [ ] **Step 5: Stop throwing the history away**

`prSetIdsForSession` (`records.ts:122-152`) already reads every working set of every exercise in the session, builds the full scored map, then collapses it to a `Set` of ids and discards the rest. Return both instead. Change the signature and the tail:

```ts
/** The PR sets in one session, and the history that decided them. Both come
    out of the same read: the map was already built and then thrown away, and
    the target on the log screen is the thing that wanted it. */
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
```

**No new round trip.** The reads are identical; only the return value widened.

- [ ] **Step 6: Update the caller**

In `src/components/SessionLog.tsx`, the query at lines 203-207 now yields an object rather than a `Set`. Rename the binding and destructure both halves out of it:

```tsx
  const outlook = useQuery(
    () => prSetIdsForSession(session.id),
    [session.id],
    ["sets", "sessions", "exercises"],
  );
  const prIds = outlook?.prIds ?? new Set<string>();
  const byExercise = outlook?.byExercise ?? new Map<string, ScoredSet[]>();
```

Keep the existing dependency array and invalidation keys exactly as they are — the read cost must not move. Import `type ScoredSet` from `@/lib/records`. Every existing use of `prIds` (the PR badge check) now reads the local `prIds` above and needs no further edit.

- [ ] **Step 7: Put the target on the sheet**

In `src/components/SessionLog.tsx`, immediately above the existing "Last time" paragraph at line 613, add:

```tsx
            {target && (
              <p data-target className="text-body font-semibold text-ink">
                Target <span className="num">{formatTarget(target, editingExercise)}</span>
              </p>
            )}
```

where `target` is computed from the map returned in Step 5, filtered to exclude the session being logged:

```tsx
  /* Only on the first working set of this exercise today. Sets 2+ already
     prefill from set 1, so repeating the target there would be noise. */
  const target =
    editing && editingExercise && !editing.isWarmup
      ? nextTarget(
          (byExercise.get(editing.exerciseId) ?? []).filter(
            (s) => s.set.sessionId !== session.id,
          ),
          editingExercise,
        )
      : null;
```

Add a muted line under the "Last time" paragraph stating the rule once, so the number is never mysterious:

```tsx
            {target && editingExercise.targetHigh !== null && (
              <p className="text-small text-ink-muted">
                Two sessions at {editingExercise.targetHigh}, then{" "}
                {formatAdded(editingExercise.incrementKg)}.
              </p>
            )}
```

**Design constraints this respects:** no new colour — the target is `text-ink` on `.num`, not `accent` (chalk means tappable and the target is not), not `record` gold (reserved), not a plate colour (colour means weight). Hierarchy comes from weight and size against the muted line below. No `LoadBar` for the target: two bars, one real and one hypothetical, would make the loadout ambiguous.

- [ ] **Step 8: Prove the read budget did not move**

```bash
npm run dev
```

then:

```bash
npm run verify:reads
```

Expected: `open the log screen` and `five fast taps` unchanged. If either rose, a per-exercise query has crept in — that is the exact failure commit `1c4fab0` fixed. Find it before committing.

- [ ] **Step 9: Use it**

Open `http://localhost:3000`, start a session, and log the same lift across three sessions: top of range, top of range again, then check the target asks for the increment at the bottom of the range.

- [ ] **Step 10: Commit**

```bash
git add src/lib/progression.ts src/lib/progression.test.ts src/lib/records.ts src/components/SessionLog.tsx
git commit -m "Say what to lift, not just what was lifted

Double progression on the user's own two numbers: work up the range at one
weight, earn the next weight by topping the range twice. The history it needs
was already being read by prSetIdsForSession and thrown away, so the target
costs no round trip. A lighter band and a heavier plate are the same
arithmetic, so bands need no branch.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 7: Make the rest timer ring

`RestTimer` (`SessionLog.tsx:68-96`) counts up forever and never tells you when to go. It also has two existing defects: `restStart` is never set back to `null`, so the timer can never be dismissed, and it is plain `useState`, so it vanishes on navigation or reload — the one exception to the file's own promise at `:61-66` that *"nothing is ever lost"*.

**Files:**
- Create: `src/lib/rest.ts`
- Modify: `src/lib/date.ts:35-39`, `src/components/SessionLog.tsx:68-96, 211, 259-267, 401-403`, `src/app/settings/page.tsx`, `src/app/kit/page.tsx`
- Optional: `public/sw.js` (a `notificationclick` handler only)

**Interfaces:**
- Consumes: `Exercise.restTargetSeconds` (Task 5).
- Produces:
  ```ts
  export function armRest(seconds: number): void;   // unlock audio, take the wake lock
  export function fireRest(): void;                 // beep + vibrate + notification
  export function releaseRest(): void;              // drop the wake lock
  export async function askToNotify(): Promise<NotificationPermission>;
  ```

**Read this before writing a line of it — what is and is not possible.**

| Where | Screen on, app open | App backgrounded | Screen locked |
|---|---|---|---|
| Android, installed PWA | Beep, vibrate and notification all fire | Late, throttled; notification is the best channel | Unreliable; OEM Doze varies |
| iOS, installed PWA | Beep fires; **vibrate is not supported**; notification needs iOS 16.4+, home-screen install and a permission grant made inside a real click | JavaScript is suspended | **Nothing client-side fires.** Full stop |

The only mechanism that fires with the screen off on both platforms is server-sent Web Push, which needs a server to hold a VAPID key and fire at `t+90s`. This app has no server components and no route handlers by design — D6. **Do not write copy that promises an alert with the screen off.**

So the design is three layers, and the first two are what actually make it work:

- **Layer 0 — never count ticks.** Keep `startedAt` as an absolute epoch millisecond and compare against `Date.now()`. Evaluate on every tick *and* on `visibilitychange`, `focus` and `pageshow`. The alert can be late; it can never be silently skipped. Persist `{ sessionId, startedAt, target }` to `localStorage` so it survives navigation and reload.
- **Layer 1 — hold a Screen Wake Lock while a rest target is running.** This is the real answer to "so I do not have to watch the screen". If the screen never sleeps, the page stays foreground, timers are not throttled, and Layer 2 lands on time. Acquire it inside the same tap that closes the set — that satisfies the user-gesture requirement. Wake locks are auto-released when the page hides, so re-acquire on `visibilitychange`.
- **Layer 2 — at the firing moment do all three, feature-detected:** a WebAudio beep, `navigator.vibrate`, and `registration.showNotification()` if permission was granted.

**The beep must be synthesised, not a file.** `public/sw.js:97` caches only `/_next/` and `/icons/`. An MP3 at `public/sounds/` would be outside the cache, so in a gym with no signal the fetch fails and the alert is silent — exactly when it is needed. WebAudio needs no asset, no fetch, and no `sw.js` change.

- [ ] **Step 1: Read the Next PWA guide first**

```bash
cat node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md
```

This is a modified Next.js (`AGENTS.md`). Confirm how this version wants the manifest and service worker handled before touching either. Note that the guide's push example uses a Server Action, which this app cannot use.

- [ ] **Step 2: Write the failing test for the clock formatter**

`formatClock` (`date.ts:36-39`) clamps negatives to zero, so it cannot render an overrun. Append to a new `src/lib/date.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCountdown } from "./date";

test("formatCountdown counts down to zero", () => {
  assert.equal(formatCountdown(90), "1:30");
  assert.equal(formatCountdown(5), "0:05");
  assert.equal(formatCountdown(0), "0:00");
});

test("formatCountdown keeps counting past zero, with a sign", () => {
  assert.equal(formatCountdown(-14), "+0:14");
  assert.equal(formatCountdown(-95), "+1:35");
});
```

- [ ] **Step 3: Run it and watch it fail**

```bash
npm test
```

Expected: FAIL — `formatCountdown` is not exported.

- [ ] **Step 4: Add the formatter**

Append to `src/lib/date.ts`:

```ts
/**
 * Seconds remaining, as a clock. Past zero it keeps going and wears a plus,
 * because "how long have I actually been sitting here" is the question a rest
 * timer exists to answer, and a timer frozen at 0:00 has thrown it away.
 */
export function formatCountdown(secondsLeft: number) {
  const over = secondsLeft < 0;
  const s = Math.floor(Math.abs(secondsLeft));
  const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return over ? `+${clock}` : clock;
}
```

Leave `formatClock` alone — other callers still use it. Correct its docstring at `date.ts:35` if it now over-claims.

- [ ] **Step 5: Run the tests**

```bash
npm test
```

Expected: PASS.

- [ ] **Step 6: Write the alert channels**

Create `src/lib/rest.ts`. It owns the AudioContext, the wake lock and the three channels; the component owns only the clock.

```ts
"use client";

/* =========================================================================
   The rest alert. Three channels, each independently guarded, because no
   single one of them works everywhere:

     beep   -- works on both platforms while the page is foreground
     buzz   -- Android only; iOS has never shipped the Vibration API
     banner -- needs a permission granted from a real tap, iOS 16.4+

   And one thing that is not a channel but is what actually makes the others
   land: a screen wake lock. If the screen never sleeps, the page stays
   foreground, timers are not throttled, and the beep is on time. With the
   screen locked on iOS the whole app is suspended and nothing here can run.
   That limit is real and the Settings copy says so.

   Nothing in this file may throw. A missing API is a silent no-op, because a
   rest timer is not worth an error screen mid-session.
   ========================================================================= */

let ctx: AudioContext | null = null;
let lock: WakeLockSentinel | null = null;

/** Lazily made, and resumed from inside a tap. Both platforms refuse audio
    that was not asked for by a gesture, and closing a set is that gesture. */
function audio() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as never as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Take the wake lock. Browsers drop it whenever the page hides, so this is
    also called again on every return to visibility. */
async function hold() {
  try {
    if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    lock = await navigator.wakeLock.request("screen");
  } catch {
    // Denied, or the tab lost focus mid-request. Not worth telling anyone.
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && lock === null) void hold();
  });
}

/** Called from the tap that closes a set. Unlocks audio while a gesture is
    still on the stack, and keeps the screen up for the rest that follows. */
export function armRest(seconds: number) {
  if (seconds <= 0) return;
  audio();
  void hold();
}

/** Rest is over. Every channel is optional and none of them blocks another. */
export function fireRest() {
  const c = audio();
  if (c) {
    // Two short tones. Long enough to hear over a gym, short enough not to
    // become the thing everyone looks at.
    for (const [at, hz] of [[0, 880], [0.18, 1180]] as const) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, c.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.3, c.currentTime + at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + 0.15);
      osc.connect(gain).connect(c.destination);
      osc.start(c.currentTime + at);
      osc.stop(c.currentTime + at + 0.16);
    }
  }

  // Android only. On iOS this property has never existed.
  if ("vibrate" in navigator) navigator.vibrate([200, 100, 200]);

  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    void navigator.serviceWorker?.ready
      .then((reg) => reg.showNotification("Rest is up", { tag: "arian-rest", body: "Next set." }))
      .catch(() => {});
  }
}

/** Safe to call twice, and safe to call when nothing was ever held. */
export function releaseRest() {
  void lock?.release().catch(() => {});
  lock = null;
}

/** MUST be called from inside a real click handler. A request made from an
    effect or a timeout is silently refused on iOS. */
export async function askToNotify(): Promise<NotificationPermission> {
  if (typeof Notification === "undefined") return "denied";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}
```

- [ ] **Step 7: Rebuild the timer**

In `src/components/SessionLog.tsx`:

- Replace the `restStart` state (`:211`) with `{ startedAt: number; target: number } | null`, mirrored into `localStorage` under a key that includes the session id, and read back on mount.
- In `closeSet` (`:259-267`), read the target off the closed set's exercise via the existing `byId` map (`:219`) — zero extra queries — and call `armRest(target)`.
- `RestTimer` (`:68-96`) renders `formatCountdown(target - elapsed)`, keeps a `firedRef` so the alert fires exactly once, and re-checks on `visibilitychange`, `focus` and `pageshow` as well as on each tick.
- Add a **dismiss** control that sets the state to `null` and calls `releaseRest()`. This fixes the existing defect where the timer can never go away.
- Add ±15s nudges, for the day the target is wrong.
- At zero: use `--color-warn` for the line — it is explicitly text-only (`globals.css:50-53`) and already carries "attention" in the skipped banner (`:340-344`). **Not** gold: `--color-record` is reserved (`globals.css:55-57`). **Not** a plate colour: colour means weight. Reuse the existing `stamp-in` animation once (`globals.css:308-325`) so the row arrives; add no new animation.
- When `restTargetSeconds === 0`, keep today's plain count-up and fire nothing.

- [ ] **Step 8: Put the honest copy in Settings**

In `src/app/settings/page.tsx`, following the pattern at `:229-253`, add a block with: a button that calls `askToNotify()` **inside its own click handler**, a sound on/off toggle, and this text:

> The alert needs the screen on. Rest runs while the app is open and the phone keeps the screen awake by itself. With the screen locked, iPhone stops the app's clock and nothing can ring.

- [ ] **Step 9: Add it to the kit**

`src/app/kit/page.tsx:26-36` states that every mark on the page is the shipped component. Add the rest timer in both states — counting down, and overrun.

- [ ] **Step 10: Optional — return-on-tap**

If notifications prove to work on the target device, add a `notificationclick` handler to `public/sw.js` (~8 lines: close the notification, focus an existing client or `clients.openWindow("/")`). Nothing else in `sw.js` changes; `showNotification` itself needs no service worker code. Be aware there is an open WebKit bug where `notificationclick` is never dispatched to an installed iOS PWA.

- [ ] **Step 11: Test on the real phone**

```bash
npm run build
npm run start
```

`ServiceWorker.tsx:8` registers only in production, so notifications cannot be tested with `npm run dev`. Install to the home screen over HTTPS on the LAN and check each row of the table below. **These are unverified platform claims — the Settings copy from Step 8 depends on the answers, so correct it to whatever you actually observe.**

- [ ] Android, app open, screen on — beep, vibrate, notification
- [ ] Android, app backgrounded — does the notification arrive, and how late
- [ ] iOS, app open, screen on — beep fires; confirm vibrate is absent
- [ ] iOS, permission granted from a real tap — does `showNotification` display at all
- [ ] iOS, does the wake lock hold in an installed PWA
- [ ] Both, lock the screen for 3 minutes, unlock — does the timer show the correct overrun rather than a frozen clock

- [ ] **Step 12: Check the budget and commit**

```bash
npm test
npm run lint
npm run verify:reads
```

Expected: all pass, budgets unchanged (the target is read from the exercise list already in memory).

```bash
git add -A
git commit -m "Give the rest timer a target, a bell and a memory

The timer counted up forever, could never be dismissed, and vanished on
navigation. It now counts down to a per-exercise target, keeps the screen awake
so the alert can actually land, and survives a reload through localStorage. The
beep is synthesised rather than a file, because sw.js caches only /_next/ and
/icons/ and a fetch for an MP3 would fail silently in a gym with no signal.
Elapsed is compared against a timestamp, never counted in ticks, so a throttled
tab reports the rest as late rather than pretending it never ended.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Definition of done

This plan is finished when all of the following are true:

1. `npm test` passes and runs in under two seconds.
2. `npm run lint` is clean and `npm run build` succeeds.
3. `npm run verify:reads` passes with **the budgets at `scripts/verify-reads.mjs:30-35` unchanged**.
4. `package.json` advertises no script that exits `BLOCKED`.
5. The load bar never draws more weight than was logged.
6. Opening a set in the gym shows what to aim for, and the rule behind it, in one line each.
7. The rest timer counts down to a per-exercise target, rings while the screen is on, and reports honestly how long the rest actually ran when it does not.
8. The Report says, in words, how much of a lift's gain was bodyweight — or stays silent when it cannot say so honestly.
9. Every font name, theme claim and script listed in `README.md` and `PLAN.md` matches the code.
10. A backup taken before Task 5 restores cleanly after it.

---

## Deliberately not building

Restated from `PLAN.md` section 12 and extended by this plan.

- **No Web Push, no server, no Edge Function.** D6.
- **No inferred rep ranges.** The user sets two numbers; the app does not guess them. D3.
- **No body-vs-plate split for holds**, and none on the Today or History screens. D4.
- **No smoothing of the bodyweight delta.** It would break the identity that the two halves sum to the printed total.
- **No offline write queue.** It remains the single biggest gap in the app — `SUPABASE.md` section 11 — but it is a separate plan, not a task here.

---

## Open questions

None blocking. Two things to watch during execution:

1. **The device-test table in Task 7 Step 11 can overturn the Settings copy.** Write the copy last, from what was observed, not from this document.
2. **If `npm run verify:reads` moves after Task 6**, stop. It means a per-exercise query has crept back into the log screen, which is the failure commit `1c4fab0` already fixed once.
