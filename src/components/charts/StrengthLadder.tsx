"use client";

import { useState, type ReactNode } from "react";
import { compact, INK, linear, niceBounds, PAD, steppedBandPath, steppedPath, W } from "@/lib/chart";
import { formatDate } from "@/lib/date";
import { formatScore, scoreLabel } from "@/lib/load";
import { formatDelta, type ExerciseSeries } from "@/lib/report";
import { Figure, ThinData } from "./Figure";

/* =========================================================================
   PLAN.md section 7.2. Strength moves in steps, so the line does too.

   The grey band underneath is the same set with the plate taken off: what my
   own bodyweight alone would score. The widening gap between the line and the
   band is the whole story of the program, so the y axis starts at zero. A
   truncated axis would make a small gap look like a large one.

   One lift at a time. Two lifts share no unit once a hold is in the list
   (kg·s against kg), and even two lifts in kg would need a second reading of
   the same band. The chips pick the subject; the volume grid shows them all.

   Paper cannot press a chip, so the printed report drops the picker and draws
   one ladder per lift instead. Same chart, one subject each, all of them.
   ========================================================================= */

const H = 190;

/** One lift's climb. The only thing that changes between screen and paper. */
function Ladder({
  one,
  title,
  picker,
}: {
  one: ExerciseSeries | null;
  title: string;
  picker?: ReactNode;
}) {
  const picked = one;

  const legend = [
    { label: "Total load: body plus plate", color: INK.added, mark: "line" as const },
    { label: "Personal record", color: INK.added, mark: "dot" as const },
    { label: "My bodyweight alone", color: INK.body, mark: "fill" as const },
  ];

  const table = picked
    ? {
        head: [
          "Session",
          "Date",
          scoreLabel(picked.exercise.measure),
          "Body only",
          "Added",
          "PR",
        ],
        rows: picked.points.map((p) => [
          `S${p.index}`,
          formatDate(p.date),
          p.score,
          Math.round(p.baseline * 10) / 10,
          p.addedKg,
          p.isPr ? "yes" : "",
        ]),
      }
    : undefined;

  const plot = () => {
    if (!picked) return <ThinData>No working set has been logged in this program yet.</ThinData>;

    const pts = picked.points;
    const x0 = PAD.left;
    const x1 = W - PAD.right;
    // Same rule as the load stack: the end value is a caption above the plot.
    const yTop = PAD.top + 12;
    const yBottom = H - PAD.bottom;

    const [, hi] = niceBounds(0, Math.max(...pts.map((p) => p.score)));
    const x = linear([pts[0].index, pts[pts.length - 1].index], [x0, x1]);
    const y = linear([0, hi], [yBottom, yTop]);

    const line = pts.map((p) => ({ x: x(p.index), y: y(p.score) }));
    const band = pts.map((p) => ({ x: x(p.index), y: y(p.baseline) }));
    const floor = pts.map((p) => ({ x: x(p.index), y: yBottom }));

    const ticks = [0, hi / 2, hi];
    const last = pts[pts.length - 1];

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Strength ladder for ${picked.exercise.name}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={x0}
              y1={y(t)}
              x2={x1}
              y2={y(t)}
              stroke={INK.grid}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={x0 - 6}
              y={y(t) + 3}
              textAnchor="end"
              fill={INK.axis}
              fontSize={9}
              className="num"
            >
              {compact(t)}
            </text>
          </g>
        ))}

        {/* The mass I carry anyway. Soft, because it is the floor, not the win. */}
        <path d={steppedBandPath(band, floor)} fill={INK.body} opacity={0.22} />
        <path
          d={steppedPath(band)}
          fill="none"
          stroke={INK.body}
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        <path
          d={steppedPath(line)}
          fill="none"
          stroke={INK.added}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />

        {line.map((p, i) => (
          <circle
            key={pts[i].index}
            cx={p.x}
            cy={p.y}
            r={pts[i].isPr ? 4 : 2.5}
            fill={INK.added}
            stroke={pts[i].isPr ? INK.surface : "none"}
            strokeWidth={pts[i].isPr ? 2 : 0}
          >
            <title>{`Session ${pts[i].index}: ${formatScore(pts[i].score, picked.exercise.measure)}`}</title>
          </circle>
        ))}

        {/* Only the ends carry a number. The rest live in the table. */}
        <text x={x0} y={yBottom + 14} fill={INK.axis} fontSize={9} className="num">
          S{pts[0].index}
        </text>
        {pts.length > 1 && (
          <text
            x={x1}
            y={yBottom + 14}
            textAnchor="end"
            fill={INK.axis}
            fontSize={9}
            className="num"
          >
            S{last.index}
          </text>
        )}
        <text x={x1} y={11} textAnchor="end" fill={INK.axis} fontSize={10} className="num">
          S{last.index} · {formatScore(last.score, picked.exercise.measure)}
        </text>
      </svg>
    );
  };

  const note = () => {
    if (!picked) return undefined;
    if (picked.points.length < 2) {
      return "One session so far.";
    }
    const pct = picked.deltaPct === null ? "" : ` (${picked.deltaPct > 0 ? "+" : "−"}${Math.abs(picked.deltaPct)}%)`;
    const head = `${formatScore(picked.first, picked.exercise.measure)} to ${formatScore(
      picked.last,
      picked.exercise.measure,
    )}${pct}. That is ${formatDelta(picked.deltaKg, picked.exercise.measure === "seconds" ? "kg·s" : "kg")} on total load.`;

    const s = picked.split;
    if (!s) return head;
    // The body kilos are not fake load — they are mass actually carried. Naming
    // them for what they are, rather than as the part that was not real, is the
    // difference between an honest number and a discouraging one.
    if (s.real < 0) {
      return `${head} But ${Math.abs(s.body)} kg of body went on underneath it: at my old weight this set scores ${Math.abs(s.real)} kg less than the first one.`;
    }
    if (s.body < 0) {
      return `${head} And on a body ${Math.abs(s.body)} kg lighter, so all of it is the belt and the reps.`;
    }
    return `${head} ${s.body} kg of that is bodyweight I now carry; ${s.real} kg is the belt and the reps.`;
  };

  return (
    <Figure
      title={title}
      subtitle={`${scoreLabel(picked?.exercise.measure ?? "reps")} per session.`}
      legend={picked ? legend : undefined}
      note={note()}
      table={table}
    >
      {picker}
      {plot()}
    </Figure>
  );
}

export function StrengthLadder({ series }: { series: ExerciseSeries[] }) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = series.find((s) => s.exercise.id === pickedId) ?? series[0] ?? null;

  const picker =
    series.length > 1 ? (
      <div
        role="radiogroup"
        aria-label="Lift"
        data-ladder-picker
        className="-mt-1 mb-3 flex flex-wrap gap-2"
      >
        {series.map((s) => {
          const on = s.exercise.id === (picked?.exercise.id ?? "");
          return (
            <button
              key={s.exercise.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPickedId(s.exercise.id)}
              className={`no-select min-h-[var(--tap)] rounded-md px-3 text-small font-medium ${
                on
                  ? "bg-accent text-paper"
                  : "border border-line-strong bg-surface text-ink-muted active:bg-sunken"
              }`}
            >
              {s.exercise.name}
            </button>
          );
        })}
      </div>
    ) : null;

  return (
    <>
      <div className="screen-only">
        <Ladder one={picked} title="Strength ladder" picker={picker} />
      </div>

      {/* On paper the chips are gone, so every lift is drawn rather than one. */}
      <div className="print-only">
        {series.length === 0 ? (
          <Ladder one={null} title="Strength ladder" />
        ) : (
          series.map((s) => (
            <div key={s.exercise.id} className="mb-5">
              <Ladder one={s} title={`Strength ladder — ${s.exercise.name}`} />
            </div>
          ))
        )}
      </div>
    </>
  );
}
