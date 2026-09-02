"use client";

import { useSyncExternalStore } from "react";

/* =========================================================================
   SUPABASE.md section 11. Until this migration every read and write was
   local, so no code in this app had ever handled a failed network call.
   Now every one of them is a network call, and the worst case is mid
   workout: three sets logged into a dropped connection.

   So there is one place that knows whether the app can reach the server,
   and one banner that says so. Reads report here and keep their skeleton.
   Writes throw at the call site, where the screen can say which set failed.
   ========================================================================= */

type Status = {
  online: boolean;
  /** The last read that could not reach the server. Null once one succeeds. */
  failure: string | null;
};

let status: Status = { online: true, failure: null };
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function set(next: Partial<Status>) {
  if (
    (next.online === undefined || next.online === status.online) &&
    (next.failure === undefined || next.failure === status.failure)
  ) {
    return;
  }
  status = { ...status, ...next };
  emit();
}

/** Called by every read in `useQuery` that rejects. */
export function reportFailure(err: unknown) {
  set({
    failure:
      err instanceof Error && err.message
        ? err.message
        : "Could not reach the server.",
  });
}

/** Called by every read that comes back. One good answer clears the banner. */
export function reportSuccess() {
  set({ failure: null });
}

let wired = false;

/** The browser's own opinion, which is cheap and usually right. */
function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  status = { ...status, online: navigator.onLine };
  window.addEventListener("online", () => set({ online: true, failure: null }));
  window.addEventListener("offline", () => set({ online: false }));
}

function subscribe(l: () => void) {
  wire();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const SERVER: Status = { online: true, failure: null };

export function useAppStatus(): Status {
  return useSyncExternalStore(
    subscribe,
    () => status,
    () => SERVER,
  );
}
