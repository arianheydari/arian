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
      hint="Nothing is lost. Try again, or close and reopen the app."
      onRetry={reset}
    />
  );
}
