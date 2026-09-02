"use client";

import { Failure } from "@/components/ui/Failure";

/** Anything a screen throws while rendering lands here. */
export default function ErrorScreen({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Failure
      title="Something broke"
      message={error.message || "No message came back with the failure."}
      hint="Trying again rebuilds the screen from the database. If it keeps failing, the app can be closed and opened without losing anything."
      onRetry={reset}
    />
  );
}
