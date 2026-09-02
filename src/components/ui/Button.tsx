"use client";

import { cn } from "@/lib/cn";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg";

const VARIANT: Record<Variant, string> = {
  // Contrast checked: white on #1b4de4 is 7.4:1.
  primary: "bg-accent text-white active:bg-accent-press",
  secondary: "bg-surface text-ink border border-line-strong active:bg-sunken",
  ghost: "bg-transparent text-ink-muted active:bg-sunken",
  danger: "bg-surface text-negative border border-negative/30 active:bg-negative/5",
};

const SIZE: Record<Size, string> = {
  md: "min-h-[var(--tap)] px-4 text-body",
  lg: "min-h-[var(--tap-lg)] px-5 text-h2",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  full?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  full = false,
  icon,
  className,
  children,
  ...rest
}: Props) {
  return (
    <button
      className={cn(
        "no-select inline-flex items-center justify-center gap-2 rounded-md font-medium",
        "whitespace-nowrap transition-transform duration-100 active:translate-y-px",
        // One neutral disabled look for every variant, so the label stays legible.
        "disabled:pointer-events-none disabled:border-line disabled:bg-sunken",
        "disabled:text-ink-muted disabled:active:translate-y-0",
        VARIANT[variant],
        SIZE[size],
        full && "w-full",
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
