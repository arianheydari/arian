/* =========================================================================
   The chart visual system. PLAN.md section 7: no stock bar charts, one
   coherent set of hand-built SVG, light mode, built to print.

   Every chart in this app shares these rules, so six pictures read as one:

     Frame     360 wide viewBox, drawn at up to 460 css px. Text stays close
               to its intended size at both ends, so no chart needs a resize
               observer to be legible on a phone and on paper.
     Ink       marks carry colour, text never does. Labels wear ink tokens.
     Line      2 px, non-scaling, round joins. Dots r 4 with a 2 px surface
               ring, so a point stays readable where it crosses a line.
     Grid      solid hairlines one step off the surface. Never dashed.
     Colour    one accent for the plate, one muted grey for the body. Green
               and red appear only where the number really is good or bad.
     Labels    the first and last point, or the extreme. Never every point.
               Every chart also ships its numbers as a table.

   Pure functions only. No React, no database.
   ========================================================================= */

export const W = 360;

/** Room for the y labels on the left and the x labels underneath. */
export type Pad = { top: number; right: number; bottom: number; left: number };

export const PAD: Pad = { top: 12, right: 12, bottom: 20, left: 34 };

export type Scale = (value: number) => number;

/** Flat domains would divide by zero, so they map to the middle of the range. */
export function linear(
  [d0, d1]: [number, number],
  [r0, r1]: [number, number],
): Scale {
  const span = d1 - d0;
  if (span === 0) return () => (r0 + r1) / 2;
  return (v) => r0 + ((v - d0) / span) * (r1 - r0);
}

/**
 * Pads a domain outwards to a round step, so the axis labels read cleanly.
 * The step is 1, 2 or 5 times a power of ten: a plain power of ten alone
 * would round a 128 kg lift up to a 200 kg axis and waste half the plot.
 */
export function niceBounds(min: number, max: number, steps = 3): [number, number] {
  if (min === max) return min === 0 ? [0, 1] : [Math.min(0, min), max * 1.2];
  const raw = (max - min) / steps;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  // Rounded, or a float remainder turns a clean 0 into 0.30000000000000004.
  const tidy = (v: number) => Math.round(v * 1e6) / 1e6;
  return [tidy(Math.floor(min / step) * step), tidy(Math.ceil(max / step) * step)];
}

export type Pt = { x: number; y: number };

export function linePath(points: Pt[]) {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
}

/**
 * PLAN.md section 7.2. Strength moves in steps, so the chart does too: hold
 * the old level across, then jump. Never a smooth curve through the gap.
 */
export function steppedPath(points: Pt[]) {
  if (points.length === 0) return "";
  let d = `M${points[0].x} ${points[0].y}`;
  for (const p of points.slice(1)) d += ` H${p.x} V${p.y}`;
  return d;
}

/** A closed band between an upper edge and a lower one. Both left to right. */
export function bandPath(top: Pt[], bottom: Pt[]) {
  if (top.length === 0) return "";
  return `${linePath(top)} ${[...bottom]
    .reverse()
    .map((p) => `L${p.x} ${p.y}`)
    .join(" ")} Z`;
}

/** Stepped version of the same band. Used under the strength ladder. */
export function steppedBandPath(top: Pt[], bottom: Pt[]) {
  if (top.length === 0) return "";
  const up = steppedPath(top);
  const down = [...bottom].reverse();
  let d = ` L${down[0].x} ${down[0].y}`;
  for (const p of down.slice(1)) d += ` V${p.y} H${p.x}`;
  return `${up}${d} Z`;
}

/** Axis numbers are short or they collide. 1240 -> "1.2k". */
export function compact(n: number) {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${Math.round(n / 100_000) / 10}M`;
  if (abs >= 1000) return `${Math.round(n / 100) / 10}k`;
  return String(Math.round(n * 10) / 10);
}

/* --------------------------------------------------------------- the ink */

/**
 * SVG reads the same tokens the rest of the app does, so a colour is never
 * defined twice. `--color-load-body` was darkened for the charts: the palette
 * validator put the old #a8b2bc at 2.1:1 on white, under the 3:1 a mark needs.
 *
 * The grey deliberately carries no hue. It is not a category, it is "my body,
 * the constant mass", and the one accent is the plate on top of it.
 */
export const INK = {
  body: "var(--color-load-body)",
  added: "var(--color-load-added)",
  accent: "var(--color-accent)",
  soft: "var(--color-accent-soft)",
  grid: "var(--color-line)",
  faint: "var(--color-line-strong)",
  axis: "var(--color-ink-faint)",
  surface: "var(--color-surface)",
  sunken: "var(--color-sunken)",
  positive: "var(--color-positive)",
  negative: "var(--color-negative)",
  /* A record is the only thing in the app allowed to wear gold. */
  record: "var(--color-record)",
} as const;
