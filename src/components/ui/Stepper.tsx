"use client";

import { Minus, Plus } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { reportFailure } from "@/lib/status";

/* =========================================================================
   Every number on the log screen is stored the moment it changes, so `value`
   is not local state — it is the row, read back over the network. That made
   plus and minus wait for a round trip before the digits moved, and it made
   two fast taps read the same stale number, so the second one threw the
   first one away.

   So the field shows what was asked for until the row agrees with it. Taps
   land at once and they stack — five quick presses on plus move five steps,
   which is how a working set is actually dialled in, and which neither the
   stored value nor React state can answer on its own, because five presses
   in one burst are one render. If the write never gets there the number
   snaps back to what is really stored and the banner says why, because a
   weight that looks saved and is not is the one thing this screen is not
   allowed to do.
   ========================================================================= */

function round(n: number) {
  return Math.round(n * 100) / 100;
}

type Props = {
  label: string;
  value: number;
  /** May return the write, in which case a failure snaps the field back. */
  onChange: (next: number) => void | Promise<unknown>;
  step?: number;
  /** Defaults allow negatives, which is how band assistance is recorded. */
  min?: number;
  max?: number;
  suffix?: string;
  /** Last session's number, greyed inside the field as the target to beat. */
  ghost?: string;
};

export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  suffix,
  ghost,
}: Props) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  const [seen, setSeen] = useState(value);
  /** The last number asked for, held until the stored row reports it back. */
  const [asked, setAsked] = useState<number | null>(null);
  /**
   * The same number, readable the instant it is set. React batches a burst of
   * taps into one render, so a handler that reads state sees the value from
   * before the burst and every tap in it computes the same answer.
   */
  const pending = useRef<number | null>(null);
  useEffect(() => {
    pending.current = asked;
  }, [asked]);

  // The row caught up. Hand the field back to the database.
  if (asked !== null && value === asked) setAsked(null);

  // Keep the typed draft in step when the value changes from outside — a
  // different set, a restored backup. Adjusted during render, not in an
  // effect, so there is no extra pass. A number still in flight outranks
  // it: that one is newer than anything the server can be answering yet.
  if (value !== seen) {
    setSeen(value);
    if (asked === null) setDraft(String(value));
  }

  const shown = asked ?? value;

  const clamp = (n: number) => round(Math.min(max, Math.max(min, n)));

  const send = (next: number) => {
    pending.current = next;
    setAsked(next);
    setDraft(String(next));
    Promise.resolve(onChange(next)).catch((err: unknown) => {
      pending.current = null;
      setAsked(null);
      reportFailure(err);
    });
  };

  // Stacked on the last number asked for, not on what is stored and not on
  // what is rendered, so a second tap in the same burst still counts.
  const bump = (delta: number) => send(clamp((pending.current ?? value) + delta));

  const commit = () => {
    const parsed = Number.parseFloat(draft.replace(",", "."));
    if (Number.isNaN(parsed) || clamp(parsed) === shown) setDraft(String(shown));
    else send(clamp(parsed));
  };

  // heft is the press: it sinks hard and comes back with a touch of overshoot,
  // so plus and minus feel like moving something with mass rather than
  // flipping a switch. See globals.css.
  const btn =
    "heft no-select flex h-[var(--tap-lg)] w-[var(--tap-lg)] shrink-0 items-center " +
    "justify-center rounded-md border border-line-strong bg-surface text-ink " +
    "active:bg-sunken disabled:opacity-30 " +
    "disabled:pointer-events-none";

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-small font-medium text-ink">
        {label}
      </label>

      <div className="flex items-stretch gap-2">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          className={btn}
          disabled={shown <= min}
          onClick={() => bump(-step)}
        >
          <Minus size={22} weight="bold" />
        </button>

        <div
          className={cn(
            "field flex min-h-[var(--tap-lg)] flex-1 items-center justify-center gap-1",
            "rounded-md border border-line-strong bg-surface px-2",
            "focus-within:border-accent",
          )}
        >
          <input
            id={id}
            className="stamp w-full bg-transparent text-center text-h1 font-semibold text-ink outline-none placeholder:text-ink-faint"
            inputMode="decimal"
            /* A minus sign is valid input. Band assistance is negative weight. */
            pattern="-?[0-9]*[.,]?[0-9]*"
            value={draft}
            placeholder={ghost}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          {suffix && (
            <span className="shrink-0 text-small text-ink-muted">{suffix}</span>
          )}
        </div>

        <button
          type="button"
          aria-label={`Increase ${label}`}
          className={btn}
          disabled={shown >= max}
          onClick={() => bump(step)}
        >
          <Plus size={22} weight="bold" />
        </button>
      </div>
    </div>
  );
}
