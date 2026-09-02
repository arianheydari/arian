import { bandPath, compact, INK, linear, linePath, niceBounds, PAD, W } from "@/lib/chart";
import { formatDate } from "@/lib/date";
import { formatBig, type SessionPoint } from "@/lib/report";
import { Figure, ThinData } from "./Figure";

/* =========================================================================
   PLAN.md section 7.3. The core promise, drawn: the muted lower band is my
   body, the accent band on top is the plate. Most of the load is me.

   Volume is load times reps, so a hold has none. Sessions with no rep work at
   all are left out rather than drawn as a drop to zero, which would read as a
   missed workout. The x axis keeps the real session numbers, so the gap shows.

   Band assistance is negative added weight, so the accent band can sit below
   the body line. The 2 px surface gap flips with it.
   ========================================================================= */

const H = 175;

export function LoadStack({ points }: { points: SessionPoint[] }) {
  const rows = points.filter((p) => p.volume !== 0 || p.bodyVolume !== 0);
  const dropped = points.length - rows.length;

  const legend = [
    { label: "My body", color: INK.body, mark: "fill" as const },
    { label: "The plate", color: INK.added, mark: "fill" as const },
  ];

  const table = {
    head: ["Session", "Date", "Body kg", "Plate kg", "Total kg"],
    rows: rows.map((p) => [
      `S${p.index}`,
      formatDate(p.session.date),
      formatBig(p.bodyVolume),
      formatBig(p.addedVolume),
      formatBig(p.volume),
    ]),
  };

  const plot = () => {
    if (rows.length === 0) {
      return <ThinData>No rep-based working sets yet, so there is no volume to stack.</ThinData>;
    }

    const x0 = PAD.left;
    const x1 = W - PAD.right;
    // The end value rides above the plot, never inside it: a label dropped on
    // the blue band would have to change colour to stay legible.
    const yTop = PAD.top + 12;
    const yBottom = H - PAD.bottom;

    const highest = Math.max(...rows.map((p) => Math.max(p.bodyVolume, p.volume)));
    const lowest = Math.min(0, ...rows.map((p) => p.volume));
    const [lo, hi] = niceBounds(lowest, highest);

    const x = linear([rows[0].index, rows[rows.length - 1].index], [x0, x1]);
    const y = linear([lo, hi], [yBottom, yTop]);

    const bodyTop = rows.map((p) => ({ x: x(p.index), y: y(p.bodyVolume) }));
    const zero = rows.map((p) => ({ x: x(p.index), y: y(0) }));
    const total = rows.map((p) => ({ x: x(p.index), y: y(p.volume) }));
    // The 2 px surface gap sits on whichever side the plate band grows towards.
    const gap = rows.map((p, i) => ({
      x: bodyTop[i].x,
      y: bodyTop[i].y + (p.addedVolume >= 0 ? -2 : 2),
    }));

    const last = rows[rows.length - 1];
    const ticks = [lo, hi].filter((t, i, a) => a.indexOf(t) === i);

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label="Load stack: bodyweight and added weight per session"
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
            <text x={x0 - 6} y={y(t) + 3} textAnchor="end" fill={INK.axis} fontSize={9} className="num">
              {compact(t)}
            </text>
          </g>
        ))}

        <path d={bandPath(bodyTop, zero)} fill={INK.body} opacity={0.85} />
        <path d={bandPath(total, gap)} fill={INK.added} opacity={0.9} />

        <path
          d={linePath(total)}
          fill="none"
          stroke={INK.added}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />

        <circle cx={total[total.length - 1].x} cy={total[total.length - 1].y} r={4} fill={INK.added} stroke={INK.surface} strokeWidth={2}>
          <title>{`Session ${last.index}: ${formatBig(last.volume)} kg total`}</title>
        </circle>

        <text x={x0} y={yBottom + 14} fill={INK.axis} fontSize={9} className="num">
          S{rows[0].index}
        </text>
        {rows.length > 1 && (
          <text x={x1} y={yBottom + 14} textAnchor="end" fill={INK.axis} fontSize={9} className="num">
            S{last.index}
          </text>
        )}
        <text x={x1} y={11} textAnchor="end" fill={INK.axis} fontSize={10} className="num">
          S{last.index} · {formatBig(last.volume)} kg
        </text>
      </svg>
    );
  };

  const share =
    rows.length > 0
      ? Math.round(
          (rows.reduce((s, p) => s + p.bodyVolume, 0) /
            Math.max(1, rows.reduce((s, p) => s + Math.abs(p.bodyVolume) + Math.abs(p.addedVolume), 0))) *
            100,
        )
      : 0;

  return (
    <Figure
      title="Load stack"
      subtitle="Working volume per session, split into the part that is me and the part that is iron."
      legend={legend}
      note={
        rows.length === 0
          ? undefined
          : `${share}% of the work in this program was my own bodyweight.${
              dropped > 0 ? ` ${dropped} hold-only session${dropped === 1 ? "" : "s"} left out: a hold has no reps.` : ""
            }`
      }
      table={table}
    >
      {plot()}
    </Figure>
  );
}
