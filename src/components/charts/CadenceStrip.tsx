import { INK, linear, PAD, W } from "@/lib/chart";
import type { CadencePoint } from "@/lib/report";
import { Figure, ThinData } from "./Figure";

/* =========================================================================
   PLAN.md section 7.6. The planned cycle length is the centre line. Each
   completed lap is a mark above it or below it. Above is slower than planned,
   below is faster. My discipline, in one strip.

   A lap is measured from the first session of one cycle to the first session
   of the next, so the cycle in progress has no mark yet. Colour repeats what
   the position already says, which is how the strip survives a colour-blind
   reader and a black and white print.
   ========================================================================= */

const H = 130;

export function CadenceStrip({
  points,
  planned,
}: {
  points: CadencePoint[];
  planned: number;
}) {
  const legend = [
    { label: `Planned: ${planned} days`, color: INK.faint, mark: "line" as const },
    { label: "Slower than planned", color: INK.negative, mark: "dot" as const },
    { label: "Faster or on plan", color: INK.positive, mark: "dot" as const },
  ];

  const table = {
    head: ["Cycle", "Days", "vs planned"],
    rows: points.map((p) => [
      `C${p.cycleNumber}`,
      p.days,
      `${p.days > planned ? "+" : p.days < planned ? "−" : ""}${
        Math.round(Math.abs(p.days - planned) * 10) / 10
      }`,
    ]),
  };

  const plot = () => {
    if (points.length === 0) {
      return (
        <ThinData>
          No lap of the loop is finished yet. A cycle gets a mark once the next one starts.
        </ThinData>
      );
    }

    const x0 = PAD.left;
    const x1 = W - PAD.right;
    const yTop = PAD.top;
    const yBottom = H - PAD.bottom;

    // The centre line must sit in the middle, so the scale is symmetric.
    const reach = Math.max(1, ...points.map((p) => Math.abs(p.days - planned)));
    const y = linear([planned - reach * 1.25, planned + reach * 1.25], [yBottom, yTop]);
    const x = linear(
      [points[0].cycleNumber, points[points.length - 1].cycleNumber],
      [x0 + 8, x1 - 8],
    );

    const slowest = points.reduce((a, b) => (b.days > a.days ? b : a));
    const fastest = points.reduce((a, b) => (b.days < a.days ? b : a));

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Cadence: days per cycle against a planned ${planned}`}
      >
        <line
          x1={x0}
          y1={y(planned)}
          x2={x1}
          y2={y(planned)}
          stroke={INK.faint}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
        <text x={x0 - 6} y={y(planned) + 3} textAnchor="end" fill={INK.axis} fontSize={9} className="num">
          {planned}
        </text>

        {points.map((p) => {
          const slower = p.days > planned;
          const colour = slower ? INK.negative : INK.positive;
          const label = p === slowest || p === fastest;
          return (
            <g key={p.cycleNumber}>
              <line
                x1={x(p.cycleNumber)}
                y1={y(planned)}
                x2={x(p.cycleNumber)}
                y2={y(p.days)}
                stroke={colour}
                strokeWidth={2}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={x(p.cycleNumber)}
                cy={y(p.days)}
                r={4}
                fill={colour}
                stroke={INK.surface}
                strokeWidth={2}
              >
                <title>{`Cycle ${p.cycleNumber}: ${p.days} days`}</title>
              </circle>
              {label && (
                <text
                  x={x(p.cycleNumber)}
                  y={slower ? y(p.days) - 9 : y(p.days) + 15}
                  textAnchor="middle"
                  fill={INK.axis}
                  fontSize={9}
                  className="num"
                >
                  {p.days}
                </text>
              )}
              <text
                x={x(p.cycleNumber)}
                y={yBottom + 14}
                textAnchor="middle"
                fill={INK.axis}
                fontSize={9}
                className="num"
              >
                C{p.cycleNumber}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const average =
    points.length > 0
      ? Math.round((points.reduce((s, p) => s + p.days, 0) / points.length) * 10) / 10
      : 0;

  return (
    <Figure
      title="Cadence strip"
      subtitle="How many real days each lap of the loop took."
      legend={points.length > 0 ? legend : undefined}
      note={
        points.length > 0
          ? `${average} days a lap on average, against a planned ${planned}. ${
              average > planned ? "I am slipping." : "I am on plan or ahead."
            }`
          : undefined
      }
      table={table}
    >
      {plot()}
    </Figure>
  );
}
