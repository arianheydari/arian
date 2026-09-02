"use client";

import { GearSix } from "@phosphor-icons/react";
import Link from "next/link";

export function AppBar() {
  return (
    <header
      className="fixed inset-x-0 top-0 z-40 border-b border-line bg-paper/90 backdrop-blur"
      style={{ height: "var(--app-bar-h)" }}
    >
      <div className="mx-auto flex h-full max-w-screen-sm items-center justify-between px-4">
        {/* It is a link home, so it is a target, so it gets a thumb's worth
            of height like every other one. */}
        <Link
          href="/"
          className="flex min-h-[var(--tap)] items-center text-h2 font-semibold tracking-tight text-ink"
        >
          Arian
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="no-select -mr-2 flex h-[var(--tap)] w-[var(--tap)] items-center justify-center rounded-md text-ink-muted active:bg-sunken"
        >
          <GearSix size={20} />
        </Link>
      </div>
    </header>
  );
}
