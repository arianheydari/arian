"use client";

import {
  Barbell,
  ChartLineUp,
  ClockCounterClockwise,
  ListBullets,
  Repeat,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/", label: "Today", Icon: Barbell },
  { href: "/history", label: "History", Icon: ClockCounterClockwise },
  { href: "/report", label: "Report", Icon: ChartLineUp },
  { href: "/exercises", label: "Exercises", Icon: ListBullets },
  { href: "/programs", label: "Programs", Icon: Repeat },
] as const;

export function TabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-screen-sm">
        {TABS.map(({ href, label, Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "no-select relative flex h-[var(--tab-bar-h)] flex-col items-center justify-center gap-1",
                  active ? "text-accent" : "text-ink-muted",
                )}
              >
                {/* Colour means weight in IRON, so a lit tab cannot use it.
                    The tab that is on gets chalk and a struck mark above it,
                    the way a lane is marked on a platform. */}
                {active && (
                  <span
                    aria-hidden
                    className="absolute inset-x-0 top-0 mx-auto h-0.5 w-8 rounded-b-full bg-accent"
                  />
                )}
                <Icon size={22} weight={active ? "fill" : "regular"} />
                <span className="text-micro font-medium tracking-normal">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
