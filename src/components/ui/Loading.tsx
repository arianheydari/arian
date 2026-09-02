import { Screen } from "./Screen";

/* =========================================================================
   The gap before the server answers. Longer than the old IndexedDB read, but
   still deliberately quiet: grey blocks the size of the cards that are about
   to land, and no spinner. A spinner in a short gap is a flash of anxiety,
   not information.

   The screen title is already known, so it is drawn straight away and the
   heading never moves once the data arrives.
   ========================================================================= */

export function LoadingScreen({ title }: { title: string }) {
  return (
    <Screen title={title}>
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        data-loading
        className="flex flex-col gap-3"
      >
        <span className="sr-only">Loading</span>
        <div className="h-28 animate-pulse rounded-lg bg-sunken" />
        <div className="h-16 animate-pulse rounded-lg bg-sunken" />
      </div>
    </Screen>
  );
}
