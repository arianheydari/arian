import { compact, INK, linear, niceBounds, PAD, W } from "@/lib/chart";
import type { EffortPoint } from "@/lib/report";
import { Figure, ThinData } from "./Figure";

/* =========================================================================
   PLAN.md section 7.4. X is total load, Y is how hard it felt. Dots fade from
   pale (early in the program) to solid (recent).

   When the recent dots sit lower and further right, the same weight now feels
   easier. That is real progress that no weight number shows.

   Every dot is one working set that carried an RPE. Sets logged without one
   are simply not in this chart: a guessed effort would be worse than a gap.
   ========================================================================= */

const H = 180;

/** The fade is the time axis. Pale is old, solid is recent. */
function fade(recency: number) {
  return 0.22 + 0.78 * recency;
}

export function EffortDrift({ points }: { points: EffortPoint[] }) {
  const legend = [
    {
      label: "Early in the program",
      color: "color-mix(in srgb, var(--color-accent) 26%, var(--color-surface))",
      mark: "dot" as const,
    },
    { label: "Recent", color: INK.added, mark: "dot" as const },
  ];

  const table = {
    head: ["Set", "Total load kg", "RPE"],
    rows: points.map((p) => [p.label, p.load, p.rpe]),
  };

  const plot = () => {
    if (points.length === 0) {
      return (
        <ThinData>
          No working set carries an RPE yet. Add one on a set and its dot appears here.
        </ThinData>
      );
    }

    const x0 = PAD.left;
    const x1 = W - PAD.right;
    // Extra room at the top: the axis caption sits above the highest tick.
    const yTop = PAD.top + 8;
    const yBottom = H - PAD.bottom;

    const loads = points.map((p) => p.load);
    const [lo, hi] = niceBounds(Math.min(...loads), Math.max(...loads));
    const rpeLo = Math.min(5, Math.floor(Math.min(...points.map((p) => p.rpe))));

    const x = linear([lo, hi], [x0, x1]);
    const y = linear([rpeLo, 10], [yBottom, yTop]);

    const rpeTicks = [10, 8, 6].filter((t) => t >= rpeLo);

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label="Effort drift: total load against RPE"
      >
        {rpeTicks.map((t) => (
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
              {t}
            </text>
          </g>
        ))}

        {points.map((p, i) => (
          <circle
            key={i}
            cx={x(p.load)}
            cy={y(p.rpe)}
            r={4}
            fill={INK.added}
            fillOpacity={fade(p.recency)}
            stroke={INK.surface}
            strokeWidth={2}
            strokeOpacity={0.9}
          >
            <title>{`${p.label}: ${p.load} kg at RPE ${p.rpe}`}</title>
          </circle>
        ))}

        <text x={x0} y={yBottom + 14} fill={INK.axis} fontSize={9} className="num">
          {compact(lo)} kg
        </text>
        <text x={x1} y={yBottom + 14} textAnchor="end" fill={INK.axis} fontSize={9} className="num">
          {compact(hi)} kg
        </text>
        <text x={x0 - 6} y={PAD.top - 2} textAnchor="end" fill={INK.axis} fontSize={9}>
          RPE
        </text>
      </svg>
    );
  };

  return (
    <Figure
      title="Effort drift"
      subtitle="How hard each working set felt, against what it actually weighed."
      legend={points.length > 0 ? legend : undefined}
      note={
        points.length > 0
          ? "Solid dots low and to the right are the win: heavier load, lower effort."
          : undefined
      }
      table={table}
    >
      {plot()}
    </Figure>
  );
}
