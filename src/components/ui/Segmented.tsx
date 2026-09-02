"use client";

import { cn } from "@/lib/cn";

/** A row of exclusive choices. Used where a dropdown would cost a tap. */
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
  onChange: (next: T) => void;
  /** Drops the printed label where the choices already name themselves.
      The group keeps it for a screen reader either way. */
  hideLabel?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      {!hideLabel && <span className="text-small font-medium text-ink">{label}</span>}
      <div
        role="radiogroup"
        aria-label={label}
        className="flex gap-1 rounded-md bg-sunken p-1"
      >
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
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
