"use client";

import { useQuery } from "@/lib/useQuery";
import { CalendarPlus, CaretRight, Trophy } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { LogSessionSheet } from "@/components/LogSessionSheet";
import { SessionLog } from "@/components/SessionLog";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadBar } from "@/components/ui/LoadBar";
import { LoadingScreen } from "@/components/ui/Loading";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { formatDate } from "@/lib/date";
import { formatAdded, formatEffort, formatScore, scoreLabel } from "@/lib/load";
import { allRecords } from "@/lib/records";
import {
  getActiveProgram,
  getHistory,
  getProgram,
  getSession,
  getSessionsForProgram,
  lastBodyweight,
} from "@/lib/queries";

/** No weight logged yet. Same fallback as Today. */
const DEFAULT_KG = 75;

type View = "sessions" | "records";

/* =========================================================================
   History is two screens in one, the same shape as Today. The list, or one
   session opened for editing. Opening a past session reuses the whole logging
   screen, so an old workout is edited with exactly the tools that wrote it.

   No route of its own, on purpose: a dynamic URL would need the service
   worker to hold a page per session id to survive aeroplane mode.
   ========================================================================= */

function Records() {
  const rows = useQuery(() => allRecords(), [], ["sets", "sessions", "exercises"]);
  const [openId, setOpenId] = useState<string | null>(null);

  if (!rows) return null;
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No records yet"
        body="A working set that beats every set of that lift before it."
      />
    );
  }

  const open = rows.find((r) => r.exercise.id === openId) ?? null;

  return (
    <>
      <ul data-list="records" className="flex flex-col">
        {rows.map((row) => (
          <li
            key={row.exercise.id}
            className="border-b border-line first:border-t first:border-line"
          >
            <button
              type="button"
              data-record={row.exercise.id}
              onClick={() => setOpenId(row.exercise.id)}
              className="flex min-h-[var(--tap-lg)] w-full items-center justify-between gap-3 py-3 text-left active:bg-sunken"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-body font-medium text-ink">
                  {row.exercise.name}
                  {row.exercise.archived && (
                    <span className="ml-2 text-micro font-semibold uppercase text-ink-muted">
                      Archived
                    </span>
                  )}
                </span>
                <span className="num text-small text-ink-muted">
                  {formatEffort(row.best.set)} · {formatAdded(row.best.set.addedKg)} ·{" "}
                  {formatDate(row.best.session.date)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="stamp text-right text-h2 font-semibold text-ink">
                  {formatScore(row.best.score, row.exercise.measure)}
                </span>
                <CaretRight size={16} className="text-ink-faint" />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <p className="text-small text-ink-muted">
        The number is e1RM for reps, and load times seconds for holds. Both are
        computed on total load: body plus plate.
      </p>

      {open && (
        <Sheet open onClose={() => setOpenId(null)} title={open.exercise.name}>
          <div className="flex flex-col gap-4">
            <p className="text-small text-ink-muted">
              <span className="num">{open.prs.length}</span> record
              {open.prs.length === 1 ? "" : "s"} from{" "}
              <span className="num">{open.workingSets}</span> working set
              {open.workingSets === 1 ? "" : "s"}. Newest first.
            </p>
            <ul className="overflow-hidden rounded-md border border-line">
              {open.prs.map((pr) => (
                <li
                  key={pr.set.id}
                  className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="num text-body font-medium text-ink">
                      {formatEffort(pr.set)} · {formatAdded(pr.set.addedKg)}
                    </span>
                    <span className="num text-small text-ink-muted">
                      {formatDate(pr.session.date)} · {pr.session.bodyweightKg} kg
                      bodyweight
                    </span>
                  </span>
                  <span className="num shrink-0 text-body text-ink">
                    {formatScore(pr.score, open.exercise.measure)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-small text-ink-muted">
              {scoreLabel(open.exercise.measure)} climbs down this list. The gap
              between the top row and the bottom row is the whole story.
            </p>
          </div>
        </Sheet>
      )}
    </>
  );
}

function Sessions({ onOpen }: { onOpen: (id: string) => void }) {
  const rows = useQuery(() => getHistory(), [], ["sessions", "sets", "exercises", "programs"]);
  if (!rows) return null;

  if (rows.length === 0) {
    return (
      <EmptyState
        title="No sessions yet"
        body="Newest first, once you log one."
        action={
          <Link
            href="/"
            className="inline-flex min-h-[var(--tap)] items-center text-body font-medium text-accent underline underline-offset-4"
          >
            Go to Today
          </Link>
        }
      />
    );
  }

  // One scale across the whole list, so a heavy day looks heavy next to a
  // light one rather than every row filling its own track.
  const heaviest = Math.max(1, ...rows.map((r) => (r.top ? r.top.body + r.top.added : 0)));

  return (
    <ul data-list="history" className="flex flex-col">
      {rows.map(({ session, programName, workingSets, totalSets, top }) => (
        <li
          key={session.id}
          className="border-b border-line first:border-t first:border-line"
        >
          <button
            type="button"
            data-session={session.id}
            onClick={() => onOpen(session.id)}
            className="flex min-h-[var(--tap-lg)] w-full flex-col gap-1.5 py-3 text-left active:bg-sunken"
          >
            <span className="flex w-full items-start justify-between gap-3">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span
                className={`text-body font-medium ${
                  session.status === "skipped"
                    ? "text-ink-muted line-through"
                    : "text-ink"
                }`}
              >
                {session.slotLabelSnap}
              </span>
              <span className="num text-small text-ink-muted">
                {formatDate(session.date)} · C{session.cycleNumber} ·{" "}
                {session.bodyweightKg} kg
              </span>
              <span className="text-small text-ink-muted">
                {programName} ·{" "}
                <span className="num">{workingSets}</span> working
                {totalSets > workingSets && (
                  <>
                    {" "}
                    · <span className="num">{totalSets - workingSets}</span> warm-up
                  </>
                )}
              </span>
            </span>
            {/* The day's top working set. It is what the session is
                remembered by, and it makes the row readable at arm's length. */}
            {top ? (
              <span className="stamp shrink-0 text-right text-h1 font-semibold leading-none text-ink">
                {Math.round((top.body + top.added) * 10) / 10}
                <span className="ml-1 font-sans text-small font-normal text-ink-muted">kg</span>
              </span>
            ) : (
              <CaretRight size={16} className="mt-1 shrink-0 text-ink-faint" />
            )}
            </span>
            {top && <LoadBar body={top.body} added={top.added} max={heaviest} />}
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function HistoryPage() {
  const [view, setView] = useState<View>("sessions");
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);

  const session = useQuery(
    () => (openId ? getSession(openId) : Promise.resolve(null)),
    [openId],
    ["sessions"],
  );
  const program = useQuery(
    () => (session ? getProgram(session.programId) : Promise.resolve(null)),
    [session?.programId],
    ["programs"],
  );

  const active = useQuery(() => getActiveProgram(), [], ["programs"]);
  const sessions = useQuery(
    () => (active ? getSessionsForProgram(active.id) : Promise.resolve([])),
    [active?.id],
    ["sessions"],
  );
  const lastKg = useQuery(() => lastBodyweight(), [], ["sessions"]);

  // One session opened swaps the whole screen, exactly like Today does.
  if (openId) {
    if (!session || !program) return <LoadingScreen title="History" />;
    return (
      <SessionLog
        key={session.id}
        title="Edit session"
        session={session}
        program={program}
        nextLabel={null}
        showDate
        onBack={() => setOpenId(null)}
        onDeleted={() => setOpenId(null)}
      />
    );
  }

  return (
    <Screen
      title="History"
      status={
        view === "sessions"
          ? "Every session, newest first"
          : "The standing best of every lift"
      }
    >
      <Segmented<View>
        label="View"
        hideLabel
        value={view}
        options={[
          { value: "sessions", label: "Sessions" },
          { value: "records", label: "Records" },
        ]}
        onChange={setView}
      />

      {view === "sessions" ? (
        <>
          <Sessions onOpen={setOpenId} />
          {active && sessions ? (
            <Button
              full
              variant="secondary"
              icon={<CalendarPlus size={16} weight="bold" />}
              onClick={() => setSheet(true)}
            >
              Add a session I forgot
            </Button>
          ) : (
            <Card>
              <p className="text-small text-ink-muted">
                Start a program to add a backdated session. Finished programs keep
                their history, but new sessions go into the active one.
              </p>
            </Card>
          )}
        </>
      ) : (
        <Records />
      )}

      {sheet && active && sessions && (
        <LogSessionSheet
          program={active}
          sessions={sessions}
          defaultKg={lastKg ?? DEFAULT_KG}
          title="Add past session"
          onClose={() => setSheet(false)}
          onSaved={(id) => {
            setView("sessions");
            setOpenId(id);
          }}
        />
      )}

      {view === "sessions" && (
        <p className="flex items-center gap-2 text-small text-ink-muted">
          <Trophy size={16} />
          Open any session to edit it. Records update as soon as you do.
        </p>
      )}
    </Screen>
  );
}
