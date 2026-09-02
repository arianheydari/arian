import { INK, linear, linePath } from "@/lib/chart";
import { formatBig, type ExerciseSeries } from "@/lib/report";
import { Figure, ThinData } from "./Figure";

/* =========================================================================
   PLAN.md section 7.5. One tiny sparkline per exercise, in a grid. Instantly
   shows which lift is climbing and which one has stalled.

   Each sparkline has its own scale, because a lift is only ever compared with
   itself: a hold is measured in kg·s and a pull-up in kg·reps, and the two
   must never share an axis. Sessions where a lift was not trained are left
   out of its line rather than drawn as zero.
   ========================================================================= */

const SW = 120;
const SH = 34;

function Spark({ series }: { series: ExerciseSeries }) {
  // Only the sessions this lift actually appeared in. A zero would be a lie.
  const values = series.work
    .map((work, i) => ({ work, i }))
    .filter((d) => d.work > 0);

  const lo = Math.min(...values.map((d) => d.work));
  const hi = Math.max(...values.map((d) => d.work));
  const x = linear([0, Math.max(1, values.length - 1)], [6, SW - 6]);
  const y = linear(lo === hi ? [lo - 1, hi + 1] : [lo, hi], [SH - 5, 5]);
  const pts = values.map((d, i) => ({ x: x(i), y: y(d.work) }));
  const end = pts[pts.length - 1];

  const first = values[0].work;
  const final = values[values.length - 1].work;
  const trend = values.length < 2 || final === first ? "flat" : final > first ? "climbing" : "down";

  return (
    <li className="flex flex-col gap-1 rounded-md border border-line p-3">
      <span className="text-small font-medium text-ink">{series.exercise.name}</span>
      <svg
        viewBox={`0 0 ${SW} ${SH}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${series.exercise.name}: work per session`}
      >
        {pts.length > 1 && (
          <path
            d={linePath(pts)}
            fill="none"
            stroke={INK.added}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <circle cx={end.x} cy={end.y} r={4} fill={INK.added} stroke={INK.surface} strokeWidth={2} />
      </svg>
      <span className="num text-micro tracking-normal text-ink-muted">
        {formatBig(series.totalWork)} {series.exercise.measure === "seconds" ? "kg·s" : "kg"} ·{" "}
        {values.length} session{values.length === 1 ? "" : "s"} · {trend}
      </span>
    </li>
  );
}

export function VolumeGrid({ series }: { series: ExerciseSeries[] }) {
  const withWork = series.filter((s) => s.work.some((w) => w > 0));

  const table = {
    head: ["Lift", "Total work", "First", "Last"],
    rows: withWork.map((s) => {
      const done = s.work.filter((w) => w > 0);
      return [
        s.exercise.name,
        formatBig(s.totalWork),
        formatBig(done[0]),
        formatBig(done[done.length - 1]),
      ];
    }),
  };

  return (
    <Figure
      title="Volume grid"
      subtitle="Work done per session, one small line per lift. Each line has its own scale."
      note="Compare a line with itself, never with its neighbour. The shape is the message."
      table={table}
    >
      {withWork.length === 0 ? (
        <ThinData>No lift has enough logged work to draw a line yet.</ThinData>
      ) : (
        <ul data-volume-grid className="grid grid-cols-2 gap-2">
          {withWork.map((s) => (
            <Spark key={s.exercise.id} series={s} />
          ))}
        </ul>
      )}
    </Figure>
  );
}
