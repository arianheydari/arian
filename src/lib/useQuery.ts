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

   Known regression: every mutation refetches every live query, not just
   the affected ones. A screen with six queries makes six round trips per
   logged set. Acceptable for one user. Measure before optimising.
   ========================================================================= */

let revision = 0;
const listeners = new Set<() => void>();

/** Called by every mutation in queries.ts after a successful write. */
export function invalidate() {
  revision++;
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Drop-in for dexie's useLiveQuery: undefined while loading. */
export function useQuery<T>(
  fn: () => Promise<T>,
  deps: unknown[],
): T | undefined {
  const rev = useSyncExternalStore(
    subscribe,
    () => revision,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, rev]);

  return value;
}
