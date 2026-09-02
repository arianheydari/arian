import { INK, W } from "@/lib/chart";
import type { RibbonCycle } from "@/lib/report";
import { Figure, ThinData } from "./Figure";

/* =========================================================================
   PLAN.md section 7.1. Each cycle is a small cluster of slot marks, so the
   whole program is legible in one glance. Filled = trained, hollow = rest,
   struck through = skipped, ringed = a record was set that day.

   Clusters wrap onto rows rather than scrolling sideways, because the point
   of this chart is that the whole band is visible at once.
   ========================================================================= */

// The record ring sits 2.5 outside its mark, so the slot gap has to clear two
// of them or neighbouring cells read as one blob.
const CELL = 13;
const SLOT_GAP = 9;
const CLUSTER_GAP = 22;
const LABEL = 16;
const ROW_GAP = 10;

function Mark({ x, y, cell }: { x: number; y: number; cell: RibbonCycle["cells"][number] }) {
  const box = { x, y, width: CELL, height: CELL, rx: 3 };

  return (
    <g>
      <title>{`${cell.label}: ${cell.state}${cell.hasPr ? ", record set" : ""}`}</title>

      {cell.state === "rest" && (
        <circle
          cx={x + CELL / 2}
          cy={y + CELL / 2}
          r={3.5}
          fill="none"
          stroke={INK.faint}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}

      {cell.state === "empty" && <rect {...box} fill={INK.sunken} />}

      {/* A day trained is a day I showed up, so it is chalk. Gold is reserved
          for the record ring below: colour has to keep meaning one thing. */}
      {cell.state === "done" && <rect {...box} fill={INK.accent} />}

      {cell.state === "skipped" && (
        <>
          <rect {...box} fill="none" stroke={INK.faint} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          <line
            x1={x + 1.5}
            y1={y + CELL - 1.5}
            x2={x + CELL - 1.5}
            y2={y + 1.5}
            stroke={INK.axis}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}

      {/* The ring sits outside the mark, so the fill keeps its full weight. */}
      {cell.hasPr && (
        <rect
          x={x - 2.5}
          y={y - 2.5}
          width={CELL + 5}
          height={CELL + 5}
          rx={5}
          fill="none"
          stroke={INK.record}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
}

export function CycleRibbon({ cycles }: { cycles: RibbonCycle[] }) {
  const table = {
    head: ["Cycle", "Trained", "Skipped", "Records"],
    rows: cycles.map((c) => [
      `C${c.cycleNumber}`,
      c.cells.filter((x) => x.state === "done").length,
      c.cells.filter((x) => x.state === "skipped").length,
      c.cells.filter((x) => x.hasPr).length,
    ]),
  };

  const legend = [
    { label: "Trained", color: INK.accent, mark: "fill" as const },
    { label: "Rest", color: INK.faint, mark: "hollow" as const },
    { label: "Skipped", color: INK.faint, mark: "strike" as const },
    { label: "Record set", color: INK.record, mark: "ring" as const },
  ];

  const body = () => {
    if (cycles.length === 0) {
      return <ThinData>No cycle has started yet. Log a session and the band begins.</ThinData>;
    }

    // Widest cluster sets the pitch, so every row lines up down the page.
    const widest = Math.max(...cycles.map((c) => c.cells.length));
    const clusterW = widest * (CELL + SLOT_GAP) - SLOT_GAP;
    const perRow = Math.max(1, Math.floor((W + CLUSTER_GAP) / (clusterW + CLUSTER_GAP)));
    const rows = Math.ceil(cycles.length / perRow);
    const rowH = CELL + LABEL + ROW_GAP;
    const height = rows * rowH - ROW_GAP + 4;

    return (
      <svg
        viewBox={`-3 -3 ${W + 6} ${height + 6}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Cycle ribbon: ${cycles.length} cycles`}
      >
        {cycles.map((cycle, i) => {
          const col = i % perRow;
          const row = Math.floor(i / perRow);
          const x0 = col * (clusterW + CLUSTER_GAP);
          const y0 = row * rowH;
          return (
            <g key={cycle.cycleNumber}>
              {cycle.cells.map((cell, j) => (
                <Mark
                  key={cell.slotOrder}
                  x={x0 + j * (CELL + SLOT_GAP)}
                  y={y0}
                  cell={cell}
                />
              ))}
              <text
                x={x0}
                y={y0 + CELL + LABEL - 2}
                fill={INK.axis}
                fontSize={10}
                className="num"
              >
                C{cycle.cycleNumber}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <Figure
      title="Cycle ribbon"
      subtitle="The whole program as one woven band. One cluster is one lap of the loop."
      legend={legend}
      note="Gaps in a cluster are slots that were never logged. A ring means a record was set that day."
      table={table}
    >
      {body()}
    </Figure>
  );
}
