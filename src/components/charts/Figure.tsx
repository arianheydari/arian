import type { ReactNode } from "react";

/* =========================================================================
   The frame every chart sits in: title, legend, the drawing, the numbers.

   The table is not a fallback. A tap-and-hold tooltip is no use on paper and
   no use with one hand at the gym, so every value a chart draws is also
   printed underneath it. That is the rule that lets the charts stay quiet.
   ========================================================================= */

export type LegendMark = "fill" | "line" | "dot" | "ring" | "hollow" | "strike";

export type LegendItem = { label: string; color: string; mark: LegendMark };

export type TableData = { head: string[]; rows: Array<Array<string | number>> };

function Swatch({ color, mark }: { color: string; mark: LegendMark }) {
  const common = { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": true };
  if (mark === "line")
    return (
      <svg {...common}>
        <line x1="1" y1="7" x2="13" y2="7" stroke={color} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  if (mark === "dot")
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="4" fill={color} />
      </svg>
    );
  if (mark === "ring")
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="5.5" fill="none" stroke={color} strokeWidth="1.5" />
        <circle cx="7" cy="7" r="2.5" fill={color} />
      </svg>
    );
  if (mark === "hollow")
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="3.5" fill="none" stroke={color} strokeWidth="1.5" />
      </svg>
    );
  if (mark === "strike")
    return (
      <svg {...common}>
        <rect x="1.5" y="1.5" width="11" height="11" rx="2.5" fill="none" stroke={color} strokeWidth="1.5" />
        <line x1="1.5" y1="12.5" x2="12.5" y2="1.5" stroke={color} strokeWidth="1.5" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="1" y="3" width="12" height="8" rx="2" fill={color} />
    </svg>
  );
}

export function Figure({
  title,
  subtitle,
  legend,
  note,
  table,
  children,
}: {
  title: string;
  subtitle: string;
  /** Required from two marks up. One series needs none: the title names it. */
  legend?: LegendItem[];
  /** The finding, and only a finding: one sentence that carries a number the
      chart worked out. The "how to read this" notes that used to sit here
      were teaching, and after the second reading a teacher is just noise. */
  note?: string;
  table?: TableData;
  children: ReactNode;
}) {
  return (
    <section
      data-chart={title}
      className="rounded-lg border border-line bg-surface p-4 shadow-card"
    >
      <header className="mb-1">
        <h3 className="text-h2 font-semibold text-ink">{title}</h3>
        <p className="mt-1 text-small text-ink-muted">{subtitle}</p>
      </header>

      {legend && legend.length > 0 && (
        <ul className="mb-2 mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {legend.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <Swatch color={item.color} mark={item.mark} />
              <span className="text-small text-ink-muted">{item.label}</span>
            </li>
          ))}
        </ul>
      )}

      {/* .plot is the one hook the print sheet needs to size a chart for A4. */}
      <div className="plot mx-auto mt-3 max-w-[460px]">{children}</div>

      {note && <p className="mt-3 text-small text-ink-muted">{note}</p>}

      {table && table.rows.length > 0 && (
        <details className="mt-3">
          <summary className="min-h-[var(--tap)] cursor-pointer list-none py-2 text-small font-medium text-accent">
            Show the numbers
          </summary>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full border-collapse text-small">
              <thead>
                <tr>
                  {table.head.map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={`border-b border-line px-1 py-1.5 font-medium text-ink-muted ${
                        i === 0 ? "text-left" : "text-right"
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, i) => (
                      <td
                        key={i}
                        className={`border-b border-line px-1 py-1.5 text-ink ${
                          i === 0 ? "text-left" : "num text-right"
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

/** A chart with too little behind it says so, rather than drawing a lie. */
export function ThinData({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-line-strong px-4 py-6 text-center text-small text-ink-muted">
      {children}
    </p>
  );
}
