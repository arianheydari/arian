"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { reportFailure, reportSuccess } from "./status";

/* =========================================================================
   SUPABASE.md section 9. The replacement for dexie's `useLiveQuery`.

   `useLiveQuery` re-ran its function whenever IndexedDB changed, so no
   screen in this app has ever had to think about refetching. Removing
   Dexie removes that, and 31 call sites depend on it. This is the same
   signature and the same contract — undefined means loading — so the
   migration at those sites is an import swap and nothing else.

   Rejected: TanStack Query and SWR (a dependency, a provider, and a
   rewrite of 31 call sites into a different shape), and Supabase Realtime
   (a websocket to be told about writes this tab just made).

   The regression noted here at the time — every mutation refetching every
   live query — was measured on the log screen and was the whole reason a
   tap felt slow: one `+2.5 kg` cost five round trips, four of which read
   rows the write could not have touched. So a mutation now names the
   tables it wrote and a query names the tables it reads, and the two are
   matched. A query that names nothing still refetches on everything, which
   is what the 31 call sites did before, so naming is opt-in per screen.
   ========================================================================= */

export const TABLES = [
  "exercises",
  "programs",
  "sessions",
  "sets",
  "settings",
] as const;

export type Table = (typeof TABLES)[number];

/**
 * For a query whose answer nothing on the screen can change — one that reads
 * only rows this screen is not allowed to write. It refetches when its own
 * deps move and never because of a write.
 */
export const FIXED: readonly Table[] = [];

const revision: Record<Table, number> = {
  exercises: 0,
  programs: 0,
  sessions: 0,
  sets: 0,
  settings: 0,
};

const listeners = new Set<() => void>();

/**
 * Called by every mutation in queries.ts after a successful write, naming the
 * tables it wrote. Naming none means "everything", which is what a write with
 * no better answer should say.
 *
 * Several writes in one action (a restore, a copied session) land in one
 * notification: the bump is immediate, the wake-up is on the next tick, so
 * the screen re-reads once when the action finishes rather than once per row.
 */
export function invalidate(...tables: Table[]) {
  for (const t of tables.length > 0 ? tables : TABLES) revision[t]++;
  schedule();
}

let queued = false;

function schedule() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    for (const l of listeners) l();
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/**
 * One number that changes when any watched table changes. Summing is enough:
 * revisions only ever climb, so no two states can share a sum.
 */
function stampOf(tables: readonly Table[]) {
  let sum = 0;
  for (const t of tables) sum += revision[t];
  return sum;
}

/**
 * Drop-in for dexie's useLiveQuery: undefined while loading.
 *
 * `reads` is the list of tables the function touches. Leave it out and the
 * query refetches on every write, which is correct but costs a round trip
 * nothing asked for.
 */
export function useQuery<T>(
  fn: () => Promise<T>,
  deps: unknown[],
  reads: readonly Table[] = TABLES,
): T | undefined {
  const key = reads.join(",");
  const stamp = useSyncExternalStore(
    subscribe,
    () => stampOf(reads),
    () => 0,
  );
  const [value, setValue] = useState<T | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    fn()
      .then((v) => {
        if (!alive) return;
        reportSuccess();
        setValue(v);
      })
      .catch((err: unknown) => {
        // A read that never answers used to be impossible. Now it is a lost
        // signal, so it says so in the banner rather than sitting on a
        // skeleton for ever.
        if (alive) reportFailure(err);
      });
    return () => {
      alive = false;
    };
    // `key` is a joined string so a literal `reads` array does not count as a
    // new dependency on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, stamp, key]);

  return value;
}
