"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { reportFailure } from "@/lib/status";

/**
 * A row of exclusive choices. Used where a dropdown would cost a tap.
 *
 * Some of these write to the database, so `value` comes back a round trip
 * later and the pill would not move until it did. The chosen one is held
 * locally until the value agrees, the same way the stepper holds a number.
 * Where the value is plain local state that agreement is immediate, so this
 * costs those call sites nothing.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  /** May return the write, in which case a failure snaps the pill back. */
  onChange: (next: T) => void | Promise<unknown>;
  /** Drops the printed label where the choices already name themselves.
      The group keeps it for a screen reader either way. */
  hideLabel?: boolean;
}) {
  const [asked, setAsked] = useState<T | null>(null);
  if (asked !== null && value === asked) setAsked(null);
  const shown = asked ?? value;

  const pick = (next: T) => {
    setAsked(next);
    Promise.resolve(onChange(next)).catch((err: unknown) => {
      setAsked(null);
      reportFailure(err);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {!hideLabel && <span className="text-small font-medium text-ink">{label}</span>}
      <div
        role="radiogroup"
        aria-label={label}
        className="flex gap-1 rounded-md bg-sunken p-1"
      >
        {options.map((o) => {
          const on = o.value === shown;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(o.value)}
              className={cn(
                "no-select min-h-[var(--tap)] flex-1 rounded-sm px-2 text-small font-medium",
                "transition-colors",
                // On a dark ground the chosen pill has to be LIGHTER than its
                // track, not whiter-than-white. A raised key on a black panel.
                on
                  ? "bg-line-strong/30 text-ink shadow-card"
                  : "text-ink-muted active:bg-line-strong/15",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
