"use client";

import { useQuery } from "@/lib/useQuery";
import { CaretRight, Trophy } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { CadenceStrip } from "@/components/charts/CadenceStrip";
import { CycleRibbon } from "@/components/charts/CycleRibbon";
import { EffortDrift } from "@/components/charts/EffortDrift";
import { LoadStack } from "@/components/charts/LoadStack";
import { StrengthLadder } from "@/components/charts/StrengthLadder";
import { VolumeGrid } from "@/components/charts/VolumeGrid";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingScreen } from "@/components/ui/Loading";
import { Screen } from "@/components/ui/Screen";
import { Sheet } from "@/components/ui/Sheet";
import { formatDate } from "@/lib/date";
import { formatAdded, formatEffort, formatScore, scoreLabel } from "@/lib/load";
import { getPrograms } from "@/lib/queries";
import { buildReport, formatBig, formatDelta, type Report } from "@/lib/report";

/* =========================================================================
   PLAN.md section 8. The payoff screen. Pick a program, read what happened.

   Every number here comes from the same engines the gym screen uses, so the
   report can never disagree with the log that wrote it. Nothing on this
   screen is stored: it is all derived, every time, from the sets.

   Thin data is the normal case at the start of a block, so each chart says
   what it is missing instead of drawing a line through one point.
   ========================================================================= */

/**
 * The paper masthead. The screen has a tab bar to say where you are; a sheet
 * of A4 has nothing, so it says what it is, what it covers and when it was
 * taken. The date matters: an active program's report is true for one day.
 */
function PrintHeader({ report }: { report: Report }) {
  return (
    <div data-print-header className="print-only mb-4 border-b border-line pb-2">
      <p className="text-small uppercase tracking-[0.08em] text-ink-muted">
        Arian · Weighted calisthenics training log
      </p>
      <p className="text-h1 font-semibold text-ink">
        {report.program.name} — {report.program.status === "finished" ? "final" : "interim"}{" "}
        report
      </p>
      <p className="num text-small text-ink-muted">
        Printed {formatDate(new Date())}
      </p>
    </div>
  );
}

/** The last thing on the page repeats the one rule every number obeyed. */
function PrintFooter({ report }: { report: Report }) {
  return (
    <div data-print-footer className="print-only mt-4 border-t border-line pt-2">
      <p className="text-small text-ink-muted">
        {report.program.name} · every figure is computed on total load, body plus
        plate. Warm-ups are excluded from volume.
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "positive" | "negative";
}) {
  const colour =
    tone === "positive" ? "text-positive" : tone === "negative" ? "text-negative" : "text-ink";
  return (
    <div data-stat={label} className="rounded-md border border-line p-3">
      <p className="text-small text-ink-muted">{label}</p>
      <p className={`stamp mt-1 text-h1 font-semibold ${colour}`}>{value}</p>
      {hint && <p className="mt-0.5 text-small text-ink-muted">{hint}</p>}
    </div>
  );
}

function Header({ report }: { report: Report }) {
  const { program, points, plannedSessions, skipped } = report;

  // Two ranges, because backdating is allowed: the block as planned, and the
  // days work was actually logged on. Hiding the second would hide a session.
  const planned = `${formatDate(program.startDate)} — ${
    program.endDate ? formatDate(program.endDate) : "running"
  }`;
  const logged =
    points.length > 0
      ? `${formatDate(points[0].session.date)} — ${formatDate(
          points[points.length - 1].session.date,
        )}`
      : null;

  return (
    <Card>
      {/* The masthead above already names the program and says whether the
          block is finished, so on paper this card starts at the dates. */}
      <p className="screen-only text-small uppercase tracking-[0.08em] text-ink-muted">
        {program.status === "finished" ? "Finished program" : "Active program"}
      </p>
      <h2 className="screen-only mt-1 text-h1 font-semibold text-ink">{program.name}</h2>
      <p className="num mt-1 text-small text-ink-muted">Block: {planned}</p>
      {logged && (
        <p data-logged-range className="num text-small text-ink-muted">
          Logged: {logged}
        </p>
      )}

      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-small text-ink-muted">Cycles done</dt>
          <dd className="stamp text-h2 font-semibold text-ink">{report.cyclesCompleted}</dd>
        </div>
        <div>
          <dt className="text-small text-ink-muted">Sessions</dt>
          <dd className="stamp text-h2 font-semibold text-ink">
            {points.length}
            <span className="text-body font-normal text-ink-muted">/{plannedSessions}</span>
          </dd>
        </div>
        <div>
          <dt className="text-small text-ink-muted">Skipped</dt>
          <dd className="stamp text-h2 font-semibold text-ink">{skipped}</dd>
        </div>
      </dl>
    </Card>
  );
}

function Headline({ report }: { report: Report }) {
  const { consistency: pace, bodyweight, volume } = report;

  return (
    <Card title="Headline numbers">
      {/* One hero per view: the whole program, in one number. */}
      <div data-hero className="mb-4">
        <p className="text-small text-ink-muted">Total working volume</p>
        <p className="stamp text-[2.5rem] font-bold leading-none text-ink">
          {formatBig(volume)}
          <span className="ml-2 font-sans text-h2 font-medium text-ink-muted">kg</span>
        </p>
        <p className="mt-1 text-small text-ink-muted">
          Load times reps, warm-ups left out, computed on body plus plate.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat
          label="Days per cycle"
          value={pace ? String(Math.round(pace.avgDaysPerCycle * 10) / 10) : "—"}
          hint={pace ? `planned ${pace.planned}` : "needs one full cycle"}
          tone={pace ? (pace.slip > 0.5 ? "negative" : "positive") : "neutral"}
        />
        <Stat
          label="Bodyweight"
          value={bodyweight ? `${bodyweight.last} kg` : "—"}
          hint={bodyweight ? `${formatDelta(bodyweight.delta)} over the block` : undefined}
        />
      </div>
    </Card>
  );
}

function StrengthTable({ report }: { report: Report }) {
  if (report.series.length === 0) return null;

  return (
    <Card title="Strength change">
      <ul data-strength className="flex flex-col">
        {report.series.map((s) => {
          const unit = s.exercise.measure === "seconds" ? "kg·s" : "kg";
          const up = s.deltaKg > 0;
          const flat = s.deltaKg === 0;
          return (
            <li
              key={s.exercise.id}
              className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 last:border-b-0"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-body font-medium text-ink">{s.exercise.name}</span>
                <span className="num text-small text-ink-muted">
                  {formatScore(s.first, s.exercise.measure)} →{" "}
                  {formatScore(s.last, s.exercise.measure)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5">
                <span
                  className={`num text-body font-semibold ${
                    flat ? "text-ink-muted" : up ? "text-positive" : "text-negative"
                  }`}
                >
                  {formatDelta(s.deltaKg, unit)}
                </span>
                {s.deltaPct !== null && (
                  <span className="num text-small text-ink-muted">
                    {s.deltaPct > 0 ? "+" : s.deltaPct < 0 ? "−" : ""}
                    {Math.abs(s.deltaPct)}%
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-small text-ink-muted">
        {scoreLabel("reps")} for lifts, hold score for holds. First session of the program
        against the last one.
      </p>
    </Card>
  );
}

function Narrative({ report }: { report: Report }) {
  const { narrative, prs } = report;
  const lines: string[] = [];

  if (narrative.gain && narrative.gain.deltaPct !== null) {
    lines.push(
      `Biggest gain: ${narrative.gain.exercise.name}, ${
        narrative.gain.deltaPct > 0 ? "up" : "down"
      } ${Math.abs(narrative.gain.deltaPct)}% on ${scoreLabel(
        narrative.gain.exercise.measure,
      )}.`,
    );
  }
  if (narrative.stall && narrative.stall.deltaPct !== null) {
    lines.push(
      `Biggest stall: ${narrative.stall.exercise.name}, ${
        narrative.stall.deltaPct >= 0 ? "only up" : "down"
      } ${Math.abs(narrative.stall.deltaPct)}%.`,
    );
  }
  if (narrative.best) {
    lines.push(
      `Best single session: session ${narrative.best.index} on ${formatDate(
        narrative.best.session.date,
      )}, ${formatBig(narrative.best.volume)} kg over ${narrative.best.workingSets} working set${
        narrative.best.workingSets === 1 ? "" : "s"
      }.`,
    );
  }
  if (lines.length === 0) {
    lines.push("Not enough logged yet to say anything honest about the trend.");
  }

  return (
    <Card title="What happened">
      <ul data-narrative className="flex flex-col gap-2">
        {lines.map((line) => (
          <li key={line} className="text-body text-ink">
            {line}
          </li>
        ))}
      </ul>

      <h3 className="mt-5 flex items-center gap-2 text-h2 font-semibold text-ink">
        <Trophy size={18} />
        Records set: <span className="num">{prs.length}</span>
      </h3>
      {prs.length === 0 ? (
        <p className="mt-2 text-small text-ink-muted">
          No record in this program yet. The first working set of any lift takes one.
        </p>
      ) : (
        <ul data-prs className="mt-2 flex flex-col">
          {prs.map((pr) => (
            <li
              key={pr.set.id}
              className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-b-0"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-body text-ink">{pr.exercise.name}</span>
                <span className="num text-small text-ink-muted">
                  {formatEffort(pr.set)} · {formatAdded(pr.set.addedKg)} ·{" "}
                  {formatDate(pr.session.date)}
                </span>
              </span>
              <span className="num shrink-0 text-body font-medium text-ink">
                {formatScore(pr.score, pr.exercise.measure)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function ReportPage() {
  const programs = useQuery(() => getPrograms(), []);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);

  // Default to the active program, else the newest one. getPrograms sorts it.
  const chosen =
    programs?.find((p) => p.id === pickedId) ??
    programs?.find((p) => p.status === "active") ??
    programs?.[0] ??
    null;

  const report = useQuery(
    () => (chosen ? buildReport(chosen.id) : Promise.resolve(null)),
    [chosen?.id],
  );

  if (!programs) return <LoadingScreen title="Report" />;

  if (programs.length === 0) {
    return (
      <Screen title="Report">
        <EmptyState
          title="No program yet"
          body="A report is built from one program. Start one, log a few sessions, and this screen turns them into real numbers."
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

  if (!report) return <LoadingScreen title="Report" />;

  return (
    <Screen title="Report">
      {programs.length > 1 && (
        <Button
          full
          variant="secondary"
          data-pick-program
          onClick={() => setSheet(true)}
          icon={<CaretRight size={16} weight="bold" />}
        >
          Another program
        </Button>
      )}

      <div data-report={report.program.id} className="flex flex-col gap-5">
        <PrintHeader report={report} />
        <Header report={report} />
        <Headline report={report} />
        <StrengthTable report={report} />

        <CycleRibbon cycles={report.ribbon} />
        <StrengthLadder series={report.series} />
        <LoadStack points={report.points} />
        <EffortDrift points={report.effort} />
        <VolumeGrid series={report.series} />
        <CadenceStrip points={report.cadence} planned={report.program.slots.length} />

        <Narrative report={report} />
        <PrintFooter report={report} />
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Pick a program">
        <ul className="flex flex-col">
          {programs.map((p) => (
            <li key={p.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                data-program={p.id}
                onClick={() => {
                  setPickedId(p.id);
                  setSheet(false);
                }}
                className="flex min-h-[var(--tap-lg)] w-full flex-col items-start gap-0.5 py-3 text-left active:bg-sunken"
              >
                <span className="text-body font-medium text-ink">{p.name}</span>
                <span className="num text-small text-ink-muted">
                  {formatDate(p.startDate)} ·{" "}
                  {p.status === "finished" ? "finished" : "active"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </Screen>
  );
}
