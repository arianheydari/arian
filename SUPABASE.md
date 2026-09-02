# SUPABASE.md

Plan for moving Arian from a local IndexedDB app to a Supabase-backed app.

**Status: built.** Sections 4-13 are implemented; the SQL of sections 4, 5 and
6 is in `supabase/schema.sql`, ready to run. What is left is the dashboard work
of section 3 and the human checks in section 14 -- see "What is not done" below.

Companion to `PLAN.md`. Where the two disagree, this file wins for anything
storage-related, and `PLAN.md` must be amended (see section 13).

---

## 1. Decisions locked for this migration

| Question | Decision |
| --- | --- |
| Role of Supabase | **Sole store.** Postgres replaces IndexedDB. |
| Dexie | **Removed.** `dexie` and `dexie-react-hooks` uninstalled. |
| Accounts | **Exactly one, created by hand: `aryanuk1381@gmail.com`.** Email + password. |
| Public sign-up | **Disabled in the Supabase dashboard.** Nobody else can ever register. |
| Login UI | **A single login screen.** Email + password, plus sign-out in Settings. |
| Existing local data | **Not migrated.** Supabase starts empty. |
| Multi-device | **Supported.** Sign in on phone and laptop; same data. |
| Server-side rendering of data | **None.** The app stays 100% client-rendered. |

### Why Supabase, now answered

The owner account is the point. It buys two things IndexedDB cannot:

- **Durable storage.** Clearing browser data no longer loses anything. The
  password is the recovery key.
- **Multi-device.** Phone and laptop see the same training log.

### Consequences that were accepted, written down plainly

1. **The app no longer works offline.** Today every read and write is local, so
   the app is fully usable with no signal. After this change, every read and
   write is a network call. In a basement gym with no bars, the user cannot log
   a set. This is the single largest behaviour regression in this plan.
2. **Two devices, no merge logic.** With sign-in on two devices, simultaneous
   edits are last-write-wins. There is no `updated_at` and no conflict
   resolution. For one human this is almost always fine — but editing the same
   session on a phone and a laptop at once will silently drop one of them.
3. **`PLAN.md` section 12 explicitly forbids this.** Line 675 reads
   "No accounts, login, or cloud sync". That line must be edited, or this plan
   contradicts the project's own spec.

### The password is not a repo artifact

**The password never appears in this repository.** Not in `.env.local`, not in
code, not in this file, not in a commit. It is typed once into the Supabase
dashboard when the user is created, and typed into the login form thereafter.
Any commit containing it is a leak that must be rotated, not reverted.

Anything ever pasted into a chat, ticket or terminal history should be treated
as burned. Rotate it in **Authentication → Users → the account → reset
password** once setup is finished.

---

## 2. Ground truth about the codebase

Verified against source, not assumed.

- **Next.js `16.3.4`**, React `19.2.8`, npm (`package-lock.json`).
- **Middleware is renamed `Proxy` in Next.js 16.** The file is `proxy.ts`, not
  `middleware.ts`, and the export is `proxy()`.
  Source: `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`
  — *"Starting with Next.js 16, Middleware is now called Proxy... The
  functionality remains the same."*
  **Every Supabase Auth tutorial online says `middleware.ts`. Copying one
  verbatim produces a file Next.js 16 never runs, and the failure is silent.**
  This plan avoids the problem entirely by not using Proxy at all (section 7).
- **No `.env` file of any kind exists.** None. Not gitignored, not present.
- **No `route.ts`, no `proxy.ts`, no `middleware.ts`, no `"use server"`
  anywhere.** This app has never had a single line of server-side logic.
- `src/app/layout.tsx` is the only Server Component with content. Every page and
  almost every component is `"use client"`.
- **All five storage files are `"use client"`**: `db.ts`, `queries.ts`,
  `records.ts`, `report.ts`, `backup.ts`.
- Storage is cleanly isolated. Only these files touch `db.*`:

  | File | `db.*` call sites |
  | --- | --- |
  | `src/lib/queries.ts` | 34 |
  | `src/lib/backup.ts` | 19 |
  | `src/lib/records.ts` | 5 |
  | `src/lib/report.ts` | 4 |
  | `src/lib/db.ts` | 2 (schema + seed) |
  | `src/components/StorageGate.tsx` | 1 (`db.open()` probe only) |

  **No page or component imports Dexie directly.** They call functions from
  `queries.ts` / `records.ts` / `report.ts` / `backup.ts`. This is why the
  migration is tractable: the blast radius is five files plus the reactivity
  hook.

- **31 `useLiveQuery(...)` call sites** across 7 files. This is the hidden cost.
  Removing Dexie removes automatic re-render on write. Section 9 handles it.

### Correction worth noting

The seven starter exercises do **not** use UUIDs. `src/lib/db.ts:117` assigns
`` id: `seed-${i + 1}` `` — the strings `seed-1` .. `seed-7`. Only
user-created rows use `crypto.randomUUID()` (`src/lib/queries.ts:15-17`).
`seed-1` is not a valid Postgres `uuid`. Do not port that line. Section 6
replaces it with a database-side seed using `gen_random_uuid()`.

---

## 3. Supabase project setup

Dashboard steps, done once, by hand:

Order matters here. The seed trigger in section 6 fires when the user is
created, so **the SQL must be run before the account is created**, not after.

1. Create a project. Note the region — latency is now in the write path of
   every set logged.
2. Run the SQL in sections 4, 5 and 6, **in that order, before step 3.**
3. **Authentication → Users → Add user → Create new user.**
   Email `aryanuk1381@gmail.com`, the chosen password, and tick
   *Auto Confirm User* so no confirmation email is needed.
   → verify immediately: `select count(*) from exercises;` returns 7, and
   `select count(*) from settings;` returns 1. If either is 0, the trigger was
   not in place first — delete the user, fix the trigger, recreate the user.
4. **Authentication → Sign In / Providers → Email:**
   - leave Email enabled,
   - **turn OFF "Allow new users to sign up".** This is the lock. Without it,
     anyone with the public `anon` key can register their own account.
   - leave "Anonymous sign-ins" **off**.
5. **Disable every other provider** (Google, GitHub, magic link, phone). One
   account, one method.
6. Copy the Project URL and the `anon` public key.

The password is entered in step 3 and nowhere else in this process.

Create `.env.local` in the repo root:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```

Both need the `NEXT_PUBLIC_` prefix because the only consumer is browser code.
The `anon` key is public by design; Row Level Security is what protects the
data, not key secrecy. **The `service_role` key must never appear in this repo.**

Confirm `.env*.local` is in `.gitignore` before the first commit.

---

## 4. Schema

Names are `snake_case` in Postgres and stay `camelCase` in TypeScript. The
mapping layer in section 8 is the only place that knows about the difference.

```sql
-- Enums, from the string unions in src/lib/db.ts
create type category as enum ('pull', 'push', 'legs', 'core', 'other');
create type measure  as enum ('reps', 'seconds');
create type program_status as enum ('active', 'finished');
create type session_status as enum ('done', 'skipped');

-- exercises ---------------------------------------------------------------
create table exercises (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade
                      default auth.uid(),
  name              text not null,
  category          category not null,
  measure           measure  not null,
  bodyweight_factor real not null,
  archived          boolean not null default false,
  created_at        timestamptz not null default now()
);
create index on exercises (user_id, name);

-- programs ----------------------------------------------------------------
-- slots stays an embedded array, as jsonb, exactly as it is today.
-- Shape: [{ order:int, label:text, kind:'work'|'rest', category:category|null }]
-- Normalising it into a table would change cycle.ts, programs/page.tsx and the
-- sessions.slot_order contract for no gain on a single-user app.
create table programs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade
                  default auth.uid(),
  name          text not null,
  slots         jsonb not null default '[]'::jsonb,
  start_date    timestamptz not null,
  end_date      timestamptz,
  target_cycles integer,
  status        program_status not null default 'active'
);
create index on programs (user_id, status, start_date);

-- sessions ----------------------------------------------------------------
create table sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade
                    default auth.uid(),
  program_id      uuid not null references programs(id) on delete cascade,
  cycle_number    integer not null,
  slot_order      integer not null,
  -- Frozen label. Renaming a slot must not rewrite history. (db.ts:48)
  slot_label_snap text not null,
  date            timestamptz not null,
  bodyweight_kg   real not null,
  note            text not null default '',
  status          session_status not null
);
create index on sessions (user_id, program_id, date);
create index on sessions (user_id, program_id, cycle_number);

-- sets --------------------------------------------------------------------
create table sets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade
                default auth.uid(),
  session_id  uuid not null references sessions(id) on delete cascade,
  exercise_id uuid not null references exercises(id) on delete restrict,
  "order"     integer not null,
  reps        integer,
  seconds     integer,
  added_kg    real not null,     -- may be negative: band assistance (db.ts:64)
  rpe         real,
  is_warmup   boolean not null default false,
  note        text not null default '',

  -- Was app convention only (db.ts:61). Now enforced by the database.
  constraint reps_xor_seconds check (num_nonnulls(reps, seconds) = 1)
);
create index on sets (user_id, session_id);
create index on sets (user_id, exercise_id);

-- settings ----------------------------------------------------------------
-- Was a singleton keyed on the literal string "settings" (db.ts:73).
-- Re-keyed on user_id. The TS type must drop its `id: "settings"` field.
create table settings (
  user_id         uuid primary key references auth.users(id) on delete cascade
                    default auth.uid(),
  unit            text not null default 'kg',
  last_backup_at  timestamptz,
  backup_nag_days integer not null default 14
);
```

Deliberate choices worth defending:

- `exercise_id` uses `on delete restrict`, not `cascade`. Exercises are soft
  deleted via `archived` and history is immutable; a hard delete that silently
  erased past sets would violate the project's own rule.
- `"order"` on `sets` is a reserved word and must stay quoted everywhere.
- No `updated_at` column. Nothing in the app reads one, and this is still a
  single-writer system. Adding one would be speculative.
- No stored or materialised derived columns. `report.ts:9-16` states derived
  numbers must never be stored, because "a report that disagrees with the gym
  screen is worse than no report". `totalLoadKg` and `score` stay computed at
  read time in `load.ts` / `records.ts`.

---

## 5. Row Level Security

Without this, the public `anon` key lets anybody read every user's rows. Not
optional.

```sql
alter table exercises enable row level security;
alter table programs  enable row level security;
alter table sessions  enable row level security;
alter table sets      enable row level security;
alter table settings  enable row level security;

-- One policy per table, all verbs, owner-only.
create policy owner_all on exercises for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on programs  for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on sessions  for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on sets      for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on settings  for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
```

Because every `user_id` column defaults to `auth.uid()`, client inserts never
send `user_id`. The mapping layer in section 8 must **omit** it, not send null.

With exactly one account and sign-ups disabled, RLS looks redundant. It is not.
It is the second lock: if sign-ups are ever re-enabled by accident, or a second
account is created for testing and forgotten, RLS is what keeps the training log
private. The `anon` key is public and in the shipped JavaScript bundle.

**Verification step, do not skip:** create a throwaway second user in the
dashboard, sign in as it, and confirm it sees 7 seeded exercises and **zero**
programs, sessions or sets. Then delete it. If it can see the owner's rows, RLS
is wrong and nothing else in this plan matters.

---

## 6. Seeding a new user

`db.on("populate")` (`db.ts:112-128`) runs once per browser. Its Postgres
equivalent is a trigger on user creation, which also fixes the `seed-N` id bug.

**This must exist before the owner account is created (section 3, step 2).** It
fires once, on insert into `auth.users`. Create the account first and it never
runs — leaving an app with zero exercises and no settings row, which fails in a
confusing way rather than an obvious one.

```sql
create or replace function seed_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  insert into public.exercises (user_id, name, category, measure, bodyweight_factor)
  values
    (new.id, 'Weighted Pull-up',     'pull', 'reps',    1),
    (new.id, 'Weighted Chin-up',     'pull', 'reps',    1),
    (new.id, 'Neutral-Grip Pull-up', 'pull', 'reps',    1),
    (new.id, 'Weighted Dip',         'push', 'reps',    1),
    (new.id, 'Push-up',              'push', 'reps',    0.65),
    (new.id, 'Weighted Hang',        'pull', 'seconds', 1),
    (new.id, 'L-sit',                'core', 'seconds', 1);

  insert into public.settings (user_id) values (new.id);
  return new;
end;
$fn$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function seed_new_user();
```

`DEFAULT_SLOTS` (`db.ts:131-137`) is **not** seeded here. It is a client-side
template used only when creating a program (`queries.ts:97`). It stays a
TypeScript constant.

---

## 7. Client wiring — browser only, no Proxy, no SSR

**Recommendation: use `@supabase/supabase-js` alone. Do not install
`@supabase/ssr`. Do not create `proxy.ts`.**

Reasoning: `@supabase/ssr` exists to share an auth session between server and
browser through cookies, so Server Components and Route Handlers can read data
as the user. This app has zero of those. Adding the SSR package would introduce
cookie handling, a `proxy.ts` for token refresh, and a second client — all to
serve code paths that do not exist. `supabase-js` stores its session in
`localStorage` and refreshes tokens itself in the browser.

A real login does **not** change this. Because no server code ever reads the
user's data, the session never needs to reach the server, so it never needs to
be a cookie. The login screen is an ordinary client component.

This also sidesteps the Next.js 16 `middleware` → `proxy` rename entirely.

```
npm uninstall dexie dexie-react-hooks
npm install @supabase/supabase-js
```

New file `src/lib/supabase.ts`:

```ts
"use client";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

export function signIn(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

export function signOut() {
  return supabase.auth.signOut();
}
```

There is no `signUp` function anywhere in this app. The one account is created
by hand in the dashboard, and public sign-up is disabled server-side. Shipping a
`signUp` call would be dead code that stops being dead the moment someone
re-enables sign-ups by accident.

Generate `src/lib/database.types.ts` with the Supabase CLI
(`supabase gen types typescript`) and commit it. Without it every query result
is `any`, and `strict: true` in `tsconfig.json` buys nothing.

### `StorageGate` becomes `AuthGate`

`src/components/StorageGate.tsx` calls `db.open()` to detect blocked storage and
renders `Failure` if it throws. Same position in the tree, new job — it is now
the login wall for the whole app:

```ts
"use client";
// src/components/AuthGate.tsx  (replaces StorageGate.tsx)
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <Loading />;   // still checking
  if (session === null) return <LoginScreen />;    // signed out
  return <>{children}</>;                          // signed in
}
```

Three things this must get right:

- **`onAuthStateChange` is not optional.** A refresh token can expire or be
  revoked while the app is open. Without the listener the app keeps rendering a
  logged-in shell whose every query returns nothing, which looks like data loss.
  With it, the app falls back to the login screen.
- **Three states, not two.** `undefined` (checking) must render `Loading`, not
  the login screen — otherwise the login form flashes on every page load.
- **Error copy changes.** The old "storage is blocked" message is no longer the
  real failure. The failures now are "wrong password" and "cannot reach the
  server", and they need different messages. Never show a raw Supabase error
  string; `Invalid login credentials` is the only auth error worth surfacing
  verbatim, and it should be reworded.

### New: `src/components/LoginScreen.tsx`

Small and deliberately plain. Email field, password field, submit, one error
line. It reuses the existing `Input`, `Button`, `Screen` and `Failure`
components — no new UI primitives.

- Both fields must be real `<input>`s with `type="email"` and `type="password"`
  and `autoComplete="email"` / `"current-password"`, so the phone's password
  manager offers to fill and save. This is the difference between typing a long
  password every session and never typing it again.
- **No "sign up" link. No "forgot password" link.** Recovery is: reset it from
  the Supabase dashboard.
- Never pre-fill the email. Never hardcode `aryanuk1381@gmail.com` in the
  component — let the password manager do it. A hardcoded email in the source is
  a small privacy leak in a public repo for zero convenience gained.

### Sign-out lives in Settings

Add a sign-out button to `src/app/settings/page.tsx`. It calls `signOut()`; the
`onAuthStateChange` listener does the rest and `AuthGate` swaps to the login
screen on its own. No manual redirect, no router call.

---

## 8. Type ↔ row mapping

Two mismatches, handled in one place rather than sprinkled across call sites.

**Case.** Postgres returns `bodyweight_factor`; the app expects
`bodyweightFactor`.

**Dates.** IndexedDB stores real `Date` objects. PostgREST returns ISO strings.
Every one of `created_at`, `start_date`, `end_date`, `date`, `last_backup_at`
comes back as a string. Handing a string to code expecting a `Date` fails at
`.getTime()` — or worse, silently at a comparison.

`src/lib/backup.ts:106-115` already solves exactly this for the JSON backup
format with a `revive()` helper. **Follow that existing pattern rather than
inventing a second one.**

New file `src/lib/rows.ts` — one `fromRow` / `toRow` pair per table, five pairs
total. Example:

```ts
export function exerciseFromRow(r: Row<"exercises">): Exercise {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    measure: r.measure,
    bodyweightFactor: r.bodyweight_factor,
    archived: r.archived,
    createdAt: new Date(r.created_at),
  };
}
```

`toRow` **omits `user_id` and `id`** — the database supplies both.

The `Settings` TypeScript type drops `id: "settings"`. Grep for the literal
`"settings"` before deleting it.

`Program.slots` needs no value conversion; `jsonb` round-trips as a plain array.
It does need a cast, because the generated types will call it `Json`.

---

## 9. Replacing `useLiveQuery` — the biggest change

31 call sites. `useLiveQuery` re-runs its function whenever IndexedDB changes,
so no screen in this app has ever needed to think about refetching. Deleting
Dexie deletes that behaviour.

**Recommendation: a ~30 line local hook with the same signature. No new
dependency.**

New file `src/lib/useQuery.ts`:

```ts
"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

let revision = 0;
const listeners = new Set<() => void>();

/** Called by every mutation in queries.ts after a successful write. */
export function invalidate() {
  revision++;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Drop-in for dexie's useLiveQuery: undefined while loading. */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[]): T | undefined {
  const rev = useSyncExternalStore(subscribe, () => revision, () => 0);
  const [value, setValue] = useState<T | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    fn().then((v) => { if (alive) setValue(v); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, rev]);

  return value;
}
```

Migration is then mechanical across all 31 sites:

```diff
-import { useLiveQuery } from "dexie-react-hooks";
+import { useQuery } from "@/lib/useQuery";
-const active = useLiveQuery(() => getExercises(), []);
+const active = useQuery(() => getExercises(), []);
```

Every screen already treats `undefined` as "loading", so that contract holds.

**Rejected alternatives, and why:**

- *TanStack Query / SWR.* Real caching and retries, but a new dependency, a
  provider in `layout.tsx`, and a rewrite of all 31 sites into a different
  shape. Correct for a bigger app; over-built here.
- *Supabase Realtime.* Websocket push on table changes. On a single-device app
  the only writer is this tab, so it would pay for a websocket to be told about
  writes the tab just made. Revisit only if multi-device ever happens.

**Known regression:** every mutation refetches *all* live queries, not just
affected ones. A page with 6 queries makes 6 round trips per logged set.
Acceptable for one user. Note it; measure before optimising.

---

## 10. File-by-file migration

| File | Action |
| --- | --- |
| `src/lib/db.ts` | **Delete.** Move the exported *types* (`Category`, `Measure`, `Exercise`, `Slot`, `Program`, `Session`, `SetEntry`, `Settings`) and constants (`DEFAULT_SLOTS`, `CATEGORIES`, `CATEGORY_LABEL`) into a new `src/lib/types.ts`. Everything else goes. |
| `src/lib/supabase.ts` | **New.** Client + `signIn()` / `signOut()`. |
| `src/components/LoginScreen.tsx` | **New.** Email + password form, built from existing UI primitives. |
| `src/lib/database.types.ts` | **New, generated.** Commit it. |
| `src/lib/rows.ts` | **New.** Five `fromRow`/`toRow` pairs. |
| `src/lib/useQuery.ts` | **New.** `useQuery` + `invalidate`. |
| `src/lib/queries.ts` | **Rewrite.** 34 `db.*` calls → `supabase.from(...)`. Public function signatures stay identical. Every mutation calls `invalidate()`. |
| `src/lib/records.ts` | **Light rewrite.** 5 read call sites. Same signatures. |
| `src/lib/report.ts` | **Light rewrite.** 4 read call sites. Pure computation below the reads is untouched. |
| `src/lib/backup.ts` | **Rewrite reads/writes.** See below. |
| `src/lib/{cycle,load,date,chart,cn}.ts` | **Untouched.** Pure functions. |
| `src/components/StorageGate.tsx` | Replace with `AuthGate.tsx`: session check, `onAuthStateChange` listener, login wall, new error copy. |
| `src/app/settings/page.tsx` | Add a sign-out button. Rewrite the "stays on this device" copy (section 13). |
| 7 files using `useLiveQuery` | Swap import and call name only. |
| `src/app/layout.tsx` | Swap `StorageGate` for `AuthGate`. Stays a Server Component. |

### Points needing care in `queries.ts`

- **Drop `newId()`.** Postgres generates ids. Inserts become
  `.insert(row).select().single()` when the caller needs the new id back.
- **`addSession` (`queries.ts:222`)** writes a session and freezes
  `slotLabelSnap` from the slots array. Keep the snapshot logic exactly; only
  the write changes.
- **`copySetsInto` (`queries.ts:344`)** reads N sets and writes N sets. Use one
  bulk `.insert([...])`, not a loop, or it is N round trips.
- **`getHistory` (`queries.ts:155`)** joins sessions to programs in JS today.
  Prefer a single PostgREST nested select over two queries.
- **`getExercises`** filters `archived` in JS because IndexedDB cannot index a
  boolean (`db.ts:104`). Postgres has no such limit — push it into
  `.eq('archived', false)`.
- **Ordering** currently relies on Dexie's `orderBy`. Every query needs an
  explicit `.order(...)`. **Postgres guarantees no row order without it**, and a
  missing `.order()` produces a bug that looks random and intermittent.
- **`deleteSession` (`queries.ts:238`)** deletes child sets manually. The
  `on delete cascade` in section 4 now does this. Keep one, not both silently.
- **PostgREST returns max 1000 rows by default.** `allRecords()`,
  `buildReport()` and `buildSetsCsv()` all read every set. Add explicit
  `.range()` paging, or raise the limit, before that ceiling is hit.

### `backup.ts`

Still valuable — arguably more so, since there is no local copy at all any more.
`buildBackup` reads all five tables, `restoreBackup` clears and rewrites them.
Both work over Supabase with the same shape. Two changes:

- `restoreBackup` must not restore `user_id`; the current user's id is applied.
- `BACKUP_VERSION` stays `1`. The exported JSON shape is unchanged, since the
  mapping layer converts back to app types before serialising. If the shape does
  change, bump it — `backup.ts:132-136` already checks the version on restore.

---

## 11. Offline and the PWA — what breaks

This is the accepted cost. Written down exactly so it is not a surprise later.

- `public/sw.js:1` states: *"The app is offline-first but has no server data,
  so there is nothing to sync."* **That comment becomes false.** The service
  worker caches only the app shell, JS chunks and icons — never data. So the
  shell still loads offline and then shows an app that cannot read anything.
- **The worst case is mid-workout.** The user opens a session with signal, loses
  it, logs three sets, and every write fails. There is currently no code
  anywhere in this app that handles a failed network call, because until now no
  network call existed.
- **Signed out plus offline means locked out.** A stored session survives
  offline for as long as the refresh token is valid, so day to day this is fine.
  But after a sign-out, or once the token expires, the app cannot sign in
  without a network — the login screen is a dead end with no bars. Do not add a
  sign-out button anywhere reachable by accident; keep it at the bottom of
  Settings, behind a confirm.
- **Minimum viable handling** — do not skip this; an unhandled rejection here
  loses real training data:
  1. Every mutation in `queries.ts` returns or throws a clear error.
  2. `SessionLog` and `LogSessionSheet` surface it visibly. Never fail silently.
  3. A global online/offline banner via `navigator.onLine` plus
     `window.addEventListener('offline', ...)`.
- **`scripts/verify-offline.mjs` will fail** after this change, by design.
  Either narrow it to "the shell still renders offline" or retire it. Leaving a
  failing script wired into `package.json` is not acceptable.

If offline logging turns out to matter more in practice than expected, the
answer is the write-behind queue design that was rejected in favour of this
plan. Reopening that is a new plan, not a patch.

---

## 12. What does **not** change

Stated so the diff stays surgical.

- All UI components in `src/components/ui/`.
- All chart components in `src/components/charts/`.
- `cycle.ts`, `load.ts`, `date.ts`, `chart.ts`, `cn.ts` — pure functions.
- The computation half of `report.ts` and `records.ts`.
- Tailwind, PostCSS, ESLint, `next.config.ts`.
- `public/manifest.webmanifest`, icons, `scripts/make-icons.mjs`.
- Every page's layout, styling and component tree — except `settings/page.tsx`,
  which gains a sign-out button and new copy.

---

## 13. Copy and documentation that becomes untrue

These are user-visible falsehoods after the migration, not cosmetics.

- **`src/app/settings/page.tsx:185-187`** currently tells the user:
  *"Everything is stored on this device only, so nothing here ever leaves the
  phone."* That is false after this change. Rewrite it to say the log is stored
  in the cloud under the owner account, and that signing in on another device
  shows the same data. Do not print the account email on screen.
- **`PLAN.md:31`** — `| Users | Just me. No login, no accounts. |`
- **`PLAN.md:675`** — `- No accounts, login, or cloud sync`
- **`public/sw.js:1`** — the offline-first comment.
- **`README.md`** — check for any local-only claim.
- **`AGENTS.md` must not be hand-edited.** It is regenerated by `next dev`
  (`node_modules/next/dist/server/lib/generate-agent-files.js`).

---

## 14. Build order

Each step ends in something checkable. Do not batch them.

1. **Supabase project + schema SQL + RLS + seed trigger.** All of sections 4, 5
   and 6, before any account exists.
   → verify: five tables visible, RLS enabled on all five, trigger listed under
   `auth.users`.
2. **Create the owner account** (`aryanuk1381@gmail.com`, auto-confirmed), then
   **turn off "Allow new users to sign up"**.
   → verify: `select count(*) from exercises` = 7 and `settings` = 1. Then make a
   throwaway second user, confirm it sees none of the owner's rows, delete it.
   Then confirm a sign-up attempt with the `anon` key is rejected.
3. **`supabase.ts`, `.env.local`, generated types.**
   → verify: `npm run build` passes.
4. **`LoginScreen` + `AuthGate`.**
   → verify: signed out shows the login form; a wrong password shows a readable
   error, not a raw string; the right password shows the app; a hard refresh
   stays signed in; sign-out returns to the login form; a bad URL in
   `.env.local` shows `Failure`, not a blank page.
5. **`types.ts` + `rows.ts`; delete `db.ts`.**
   → verify: `npx tsc --noEmit` — expect errors only in not-yet-migrated files.
6. **`useQuery.ts` + swap all 31 `useLiveQuery` sites.**
   → verify: `npm run lint` clean; `grep -rn dexie src/` returns nothing.
7. **Rewrite `queries.ts`.**
   → verify: create a program, log a session with sets, edit one, delete one.
   Confirm each in the Supabase table editor.
8. **Rewrite `records.ts` and `report.ts`.**
   → verify: `npm run verify:report` and `npm run verify:cycle`; PR badges still
   appear in `SessionLog`.
9. **Rewrite `backup.ts`.**
   → verify: export JSON, wipe all rows, restore, confirm counts match. Export
   CSV and check it opens.
10. **Offline error handling + banner.**
    → verify: log a set with DevTools set to Offline; a visible error appears
    and nothing is silently lost.
11. **`npm uninstall dexie dexie-react-hooks`; fix `verify-offline.mjs`; update
    all copy in section 13.**
    → verify: full `npm run build`, then every `verify:*` script passes.

---

## 15. Open risks

1. **The password is the only key to the data.** Lose it and the recovery path
   is the Supabase dashboard, which needs the Supabase account login. Two things
   follow: store the password in a password manager, and do not lose access to
   the Supabase account itself. There is no email-reset flow in the app.
2. **"Allow new users to sign up" being on is a silent, total breach.** The
   `anon` key ships inside the public JavaScript bundle, so with sign-ups
   enabled anyone who views source can register an account on this project. RLS
   stops them reading the owner's data, but they get a free account and free
   database rows. **Re-check this setting after any Supabase dashboard change
   and after any project restore.**
3. **Last-write-wins across two devices.** No `updated_at`, no conflict
   handling. Editing the same session on a phone and a laptop at the same time
   silently drops one edit. Adding `updated_at` plus an optimistic-concurrency
   check is the fix if this ever bites; it is not worth building pre-emptively.
4. **Latency in the write path.** Every logged set is now a round trip. Region
   choice matters. Consider optimistic UI in `SessionLog` if it feels slow.
5. **The 1000-row PostgREST ceiling** on `allRecords`, `buildReport` and
   `buildSetsCsv` (section 10).
6. **Missing `.order()` clauses** producing non-deterministic display order
   (section 10).
7. **`Program.slots` as `jsonb`** cannot be constrained by the database. The
   "slot orders are never renumbered" rule (`programs/page.tsx:32-34`) stays an
   application-level promise only.
8. **Offline is still gone.** A login does not fix it. See section 11.

---

## 16. Settled

The open question from the first draft — *what does Supabase buy this app?* — is
answered: a single owner account (`aryanuk1381@gmail.com`) gives durable storage
that survives a browser wipe, and the same training log on phone and laptop.
Offline logging is the price. That trade is accepted.

Remaining judgement calls, none of them blocking:

- Whether to add optimistic UI in `SessionLog` if network latency is noticeable
  in the gym (risk 4).
- Whether to add `updated_at` if two-device editing ever collides (risk 3).
- Whether to keep or retire `scripts/verify-offline.mjs` (section 11).

---

## 17. What is not done

Written down so the gap is not a surprise. Everything else in this file is
built.

**Dashboard work, section 3.** `.env.local` already holds a project URL and an
`anon` key, and the auth endpoint answers, so the project exists. The schema
does not: every table returns `PGRST205 Could not find the table`. So, in
order:

1. Run `supabase/schema.sql` whole, in the SQL editor.
2. Create the owner account, *Auto Confirm User* ticked.
3. Verify `select count(*) from exercises` is 7 and `settings` is 1. If either
   is 0 the trigger was not in place first: delete the user, fix it, recreate.
4. Turn **off** "Allow new users to sign up", and disable every other provider.
5. Section 5's RLS check: a throwaway second user must see 7 exercises and zero
   programs, sessions and sets. Then delete it.

Nothing in the app works until step 1 and step 2 are done.

**The seven data-driven verification scripts.** `verify:exercises`, `:cycle`,
`:logging`, `:backup`, `:report`, `:print` and `:polish` all reset and read the
app's data straight out of IndexedDB, and one of them calls
`indexedDB.deleteDatabase`. None of that exists any more, so each one now stops
with a clear message instead of failing in a confusing way.

They cannot simply be pointed at Supabase, because two questions have no
obvious answer:

- **Which account may they wipe?** Their reset step is destructive. Against
  Supabase that means deleting the owner's real training log. It is harmless
  today, because the account is empty. It will not be harmless in a month.
- **Where does the password come from?** It must not enter this repo.

Two ways out, neither of them a patch: a second Supabase project used only for
tests, with its own credentials read from the environment; or accept that these
scripts wipe the real account and only ever run them deliberately.

`verify:offline` was narrowed instead of retired, per section 11. It now checks
the one thing that still has to be true: the shell renders from the service
worker cache and says plainly that there is no connection.
