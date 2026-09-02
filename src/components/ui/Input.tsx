"use client";

import { cn } from "@/lib/cn";
import { useId } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  /** Shown under the field. Guidance, not an error. */
  hint?: string;
  /** Shown under the field, replaces the hint. */
  error?: string;
  /** Last session's number, greyed inside the field as the target to beat. */
  ghost?: string;
  suffix?: ReactNode;
};

export function Input({
  label,
  hint,
  error,
  ghost,
  suffix,
  className,
  id,
  ...rest
}: Props) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const noteId = `${inputId}-note`;

  return (
    <div className="flex flex-col gap-2">
      {/* Label above the input, always. Never placeholder-as-label. */}
      <label htmlFor={inputId} className="text-small font-medium text-ink">
        {label}
      </label>

      <div
        className={cn(
          "field flex items-center gap-2 rounded-sm border bg-surface px-3",
          "min-h-[var(--tap)] focus-within:border-accent",
          error ? "border-negative" : "border-line-strong",
        )}
      >
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint || error ? noteId : undefined}
          placeholder={ghost}
          className={cn(
            "w-full bg-transparent py-2 text-ink outline-none",
            // Ghost target is #98a2ac on white: 2.9:1. Decorative hint only,
            // the real label is above, so this does not need AA body contrast.
            "placeholder:text-ink-faint",
            className,
          )}
          {...rest}
        />
        {suffix && (
          <span className="shrink-0 text-small text-ink-muted">{suffix}</span>
        )}
      </div>

      {(hint || error) && (
        <p
          id={noteId}
          className={cn(
            "text-small",
            error ? "text-negative" : "text-ink-muted",
          )}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
