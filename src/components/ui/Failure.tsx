"use client";

import { ArrowClockwise, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { Button } from "./Button";
import { Card } from "./Card";
import { Screen } from "./Screen";

/* =========================================================================
   One failure screen, used by the two things that can fail.

   The realistic cause used to be a browser refusing storage. Since the log
   moved to Supabase it is a lost connection, a signed-out session, or a
   missing `.env.local`. All three are the read failing, not the data, so it
   says the one thing that matters first — nothing was lost, the log is in
   the account — and then offers the retry.
   ========================================================================= */

export function Failure({
  title,
  message,
  hint,
  onRetry,
}: {
  title: string;
  message: string;
  hint: string;
  onRetry: () => void;
}) {
  return (
    <Screen title={title}>
      <Card>
        <p className="flex items-center gap-2 text-body font-medium text-negative">
          <WarningCircle size={18} weight="bold" />
          {title}
        </p>
        <p className="mt-2 text-body text-ink-muted">
          Nothing was written, and nothing was deleted. Your sessions are still
          in your account.
        </p>
        <p
          data-failure
          className="mt-3 rounded-sm border border-line bg-sunken px-3 py-2 text-small text-ink-muted"
        >
          {message}
        </p>
        <div className="mt-4">
          <Button
            full
            size="lg"
            icon={<ArrowClockwise size={18} weight="bold" />}
            onClick={onRetry}
          >
            Try again
          </Button>
        </div>
        <p className="mt-3 text-small text-ink-muted">{hint}</p>
        <Link
          href="/settings"
          className="mt-3 inline-flex min-h-[var(--tap)] items-center text-body font-medium text-accent underline underline-offset-4"
        >
          Go to Settings and back up
        </Link>
      </Card>
    </Screen>
  );
}
