"use client";

import { CloudSlash } from "@phosphor-icons/react";
import { useAppStatus } from "@/lib/status";

/* =========================================================================
   SUPABASE.md section 11, the accepted cost written on the screen.

   Before this migration the app worked with no signal, because every read
   and write was local. Now every one is a network call, and the worst case
   is mid workout: the shell still opens from the service worker cache, so
   without this line the app would look fine and quietly refuse to save.

   It says one thing and takes one line. It is not a card, and it is not
   dismissible, because the state it reports is not an opinion.
   ========================================================================= */

export function NetworkBanner() {
  const { online, failure } = useAppStatus();
  if (online && !failure) return null;

  return (
    <div
      data-network-banner
      role="status"
      aria-live="polite"
      className="screen-only sticky z-20 -mx-4 mb-3 flex items-center gap-2 border-b border-negative/30 bg-negative/5 px-4 py-2 text-small font-medium text-negative"
      style={{ top: "var(--app-bar-h)" }}
    >
      <CloudSlash size={16} weight="bold" className="shrink-0" />
      {online
        ? "Could not reach the server. The last thing you did may not be saved."
        : "No connection. Nothing can be saved until you are back online."}
    </div>
  );
}
