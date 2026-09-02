"use client";

import { Minus, Plus } from "@phosphor-icons/react";
import { useId, useState } from "react";
import { cn } from "@/lib/cn";

function round(n: number) {
  return Math.round(n * 100) / 100;
}

type Props = {
  label: string;
  value: number;
  onChange: (next: number) => void;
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

  // Keep the typed draft in step when the value changes from outside.
  // Adjusted during render, not in an effect, so there is no extra pass.
  if (value !== seen) {
    setSeen(value);
    setDraft(String(value));
  }

  const clamp = (n: number) => round(Math.min(max, Math.max(min, n)));
  const bump = (delta: number) => onChange(clamp(value + delta));

  const commit = () => {
    const parsed = Number.parseFloat(draft.replace(",", "."));
    if (Number.isNaN(parsed)) setDraft(String(value));
    else onChange(clamp(parsed));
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
          disabled={value <= min}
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
          disabled={value >= max}
          onClick={() => bump(step)}
        >
          <Plus size={22} weight="bold" />
        </button>
      </div>
    </div>
  );
}
