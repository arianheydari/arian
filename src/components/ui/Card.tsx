import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

/** Elevation is used only where it marks real hierarchy. Otherwise use spacing. */
export function Card({
  title,
  action,
  className,
  children,
}: {
  title?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-lg border border-line bg-surface p-4 shadow-card",
        className,
      )}
    >
      {(title || action) && (
        <header className="mb-3 flex items-baseline justify-between gap-3">
          {title && <h2 className="text-h2 font-semibold text-ink">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
