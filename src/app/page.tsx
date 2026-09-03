"use client";

import { useQuery } from "@/lib/useQuery";
import {
  ArrowCounterClockwise,
  CheckCircle,
  FloppyDisk,
  Play,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { LogSessionSheet } from "@/components/LogSessionSheet";
import { SessionLog } from "@/components/SessionLog";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingScreen } from "@/components/ui/Loading";
import { Screen } from "@/components/ui/Screen";
import { SlotStrip } from "@/components/ui/SlotStrip";
import { CATEGORY_LABEL } from "@/lib/types";
import { backupStatus } from "@/lib/backup";
import { consistency, nextUp } from "@/lib/cycle";
import { formatDate, startOfDay } from "@/lib/date";
import {
  addSession,
  getActiveProgram,
  getSessionsForProgram,
  getSetsForSession,
  lastBodyweight,
  sessionOnDate,
  updateSession,
} from "@/lib/queries";

/** No weight logged yet. Overwritten on the first session. */
const DEFAULT_KG = 75;

export default function TodayPage() {
  const program = useQuery(() => getActiveProgram(), [], ["programs"]);
  const sessions = useQuery(
    () => (program ? getSessionsForProgram(program.id) : Promise.resolve([])),
    [program?.id],
    ["sessions"],
  );
  // Today's session is the one being logged. Finding it is how the screen
  // switches from "start" to "log", and how it resumes after the app closes.
  const open = useQuery(
    () => (program ? sessionOnDate(program.id, new Date()) : Promise.resolve(null)),
    [program?.id],
    ["sessions"],
  );

  /* An open session replaces this whole screen with the log below, and the
     three reads under here feed only what it replaces. They stay declared —
     hooks cannot be skipped — but they stop asking the database, because a
     set logged in the gym should not also re-count every session in the
     account to decide whether to nag about a backup. */
  const logging = Boolean(open && !open.finishedAt);

  const lastKg = useQuery(
    () => (logging ? Promise.resolve(null) : lastBodyweight()),
    [logging],
    ["sessions"],
  );
  const backup = useQuery(
    () => (logging ? Promise.resolve(null) : backupStatus()),
    [logging],
    ["settings", "sessions"],
  );
  // Only for the finished card's set count. Not worth blocking the screen on,
  // so the count is rendered once it arrives rather than gated on it.
  const openSets = useQuery(
    () => (open && !logging ? getSetsForSession(open.id) : Promise.resolve([])),
    [open?.id, logging],
    ["sets"],
  );

  const [sheet, setSheet] = useState(false);

  if (program === undefined || !sessions || open === undefined) {
    return <LoadingScreen title="Today" />;
  }

  if (!program) {
    return (
      <Screen title="Today">
        <EmptyState
          title="No program yet"
          body="Build the loop first."
          action={
            <Link
              href="/programs"
              className="inline-flex min-h-[var(--tap)] items-center text-body font-medium text-accent underline underline-offset-4"
            >
              Go to Programs
            </Link>
          }
        />
      </Screen>
    );
  }

  const next = nextUp(program.slots, sessions);
  const pace = consistency(program.slots, sessions);

  const nextSlotName = next?.slot?.label ?? (next ? `Slot ${next.slotOrder}` : null);
  const nextLabel =
    next && nextSlotName
      ? next.slot?.category
        ? `${nextSlotName} — ${CATEGORY_LABEL[next.slot.category]}`
        : nextSlotName
      : null;

  /** One tap. Next slot, today, last known bodyweight. Everything is editable
      on the log screen afterwards, so nothing here needs asking first.

      The weight is read here rather than held live, because the only moment
      it is needed is this one, and holding it would put a read of every
      session behind every set logged on the screen this one opens. */
  const startNow = async () => {
    if (!next) return;
    await addSession(
      {
        programId: program.id,
        cycleNumber: next.cycleNumber,
        slotOrder: next.slotOrder,
        date: startOfDay(new Date()),
        bodyweightKg: (await lastBodyweight()) ?? DEFAULT_KG,
        note: "",
        status: "done",
      },
      program.slots,
    );
  };

  // Today turns into the log screen as soon as a session exists for today, and
  // stays there until Done is tapped. A finished session falls through to the
  // summary below, where the card offers Reopen.
  if (open && !open.finishedAt) {
    return (
      <SessionLog
        key={open.id}
        session={open}
        program={program}
        nextLabel={nextLabel}
        onStartNext={startNow}
        onDone={() => updateSession(open.id, { finishedAt: new Date() })}
      />
    );
  }

  return (
    <Screen
      title="Today"
      status={
        next ? (
          <>
            {program.name} · Cycle {next.cycleNumber}
          </>
        ) : (
          program.name
        )
      }
      aside={<SlotStrip slots={program.slots} activeOrder={next?.slotOrder ?? null} />}
    >
      {/* Today is finished but not gone. It sits above Next up because it is
          the thing that just happened, and Reopen is one tap away for the set
          you remembered on the walk home. */}
      {open && (
        <section
          data-finished
          className="rounded-md border-l-2 border-positive bg-surface px-4 py-3"
        >
          <p className="flex items-center gap-2 text-body font-medium text-positive">
            <CheckCircle size={18} weight="bold" />
            {open.slotLabelSnap} done
          </p>
          <p className="mt-1 text-small text-ink-muted">
            {openSets === undefined
              ? " "
              : `${openSets.length} ${openSets.length === 1 ? "set" : "sets"} · ${open.bodyweightKg} kg`}
          </p>
          <Button
            variant="ghost"
            className="mt-2 -ml-3"
            icon={<ArrowCounterClockwise size={16} weight="bold" />}
            onClick={() => updateSession(open.id, { finishedAt: null })}
          >
            Reopen
          </Button>
        </section>
      )}

      {next ? (
        /* The one card on this screen, because starting the session is the
           one thing the screen is for. Everything under it is reference. */
        <Card>
          <p className="label">
            Next up
          </p>
          <p data-next className="stamp mt-2 text-display font-bold text-ink">
            {next.slot?.label ?? `Slot ${next.slotOrder}`}
            {next.slot?.category ? ` — ${CATEGORY_LABEL[next.slot.category]}` : ""}
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <Button
              full
              size="lg"
              icon={<Play size={18} weight="fill" />}
              onClick={startNow}
            >
              Start session
            </Button>
            <Button full variant="secondary" onClick={() => setSheet(true)}>
              Other slot or date
            </Button>
          </div>
        </Card>
      ) : (
        <EmptyState
          title="No work slots"
          body="Every slot in this loop is rest."
        />
      )}

      {/* PLAN.md section 9: the data lives in one browser. Nag, do not block. */}
      {backup?.due && (
        /* A warning is not a card. It is an edge marker on the ground, the
           same shape as the skipped marker in the log. */
        <section className="rounded-md border-l-2 border-warn bg-surface px-4 py-3">
          <p
            data-nag
            className="flex items-center gap-2 text-body font-medium text-warn"
          >
            <FloppyDisk size={18} weight="bold" />
            {backup.daysSince === null
              ? "Never backed up"
              : `Last backup was ${backup.daysSince} days ago`}
          </p>
          <Link
            href="/settings"
            className="mt-2 inline-flex min-h-[var(--tap)] items-center text-body font-medium text-accent underline underline-offset-4"
          >
            Back up now
          </Link>
        </section>
      )}

      {/* The discipline score. One number, at the size it deserves, with no
          box around it: a card here would rank it level with starting a
          session, and it is not that. */}
      {pace && (
        <section className="flex items-end justify-between gap-4 border-y border-line py-4">
          <div>
            <p className="label">
              Days per cycle
            </p>
            <p className="mt-1.5 flex items-baseline gap-2 text-ink">
              <span className="stamp text-[2.25rem] font-bold leading-none">
                {pace.avgDaysPerCycle.toFixed(1)}
              </span>
              <span className="num text-small text-ink-muted">planned {pace.planned}</span>
            </p>
          </div>
          <p
            className={`text-small font-medium ${
              pace.slip > 0.5 ? "text-warn" : "text-positive"
            }`}
          >
            {pace.slip > 0.5
              ? `Slipping ${pace.slip.toFixed(1)} d`
              : "On pace"}
          </p>
        </section>
      )}

      {sessions.length > 0 && (
        <section className="flex flex-col">
          <h2 className="label">
            Logged so far
          </h2>
          <ul data-list="sessions" className="mt-2 flex flex-col">
            {sessions.slice(0, 5).map((s) => (
              <li
                key={s.id}
                data-cycle={s.cycleNumber}
                data-slot={s.slotOrder}
                className="flex items-center justify-between gap-3 border-b border-line py-2.5 first:border-t first:border-line"
              >
                <div className="flex min-w-0 items-baseline gap-2">
                  <span className="num shrink-0 text-small text-ink-muted">
                    C{s.cycleNumber}
                  </span>
                  <span
                    className={`truncate text-body font-medium ${
                      s.status === "skipped" ? "text-ink-muted line-through" : "text-ink"
                    }`}
                  >
                    {s.slotLabelSnap}
                  </span>
                </div>
                <span className="num shrink-0 text-small text-ink-muted">
                  {formatDate(s.date)} · {s.bodyweightKg} kg
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet && (
        <LogSessionSheet
          program={program}
          sessions={sessions}
          defaultKg={lastKg ?? DEFAULT_KG}
          onClose={() => setSheet(false)}
        />
      )}
    </Screen>
  );
}
