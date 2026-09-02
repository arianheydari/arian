import type { ReactNode } from "react";

/* =========================================================================
   The masthead every screen starts with.

   The title alone repeated the tab that was already lit underneath it, and
   spent the best 80px on the page saying nothing. So it now carries state:
   a mono line under the title that says where in the loop I am, or how much
   is logged. The hairline under it is what separates the header from the
   content, in place of the white card that used to do that job.
   ========================================================================= */

export function Screen({
  title,
  status,
  aside,
  children,
}: {
  title: string;
  /** One mono line of state. Always the answer to "where am I?". */
  status?: ReactNode;
  /** A single control that belongs to the whole screen, right aligned. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    /* data-screen is what the one entrance in globals.css hangs off: the
       masthead lands, then each block under it settles a beat later, once. */
    <div data-screen className="flex flex-col gap-5 pt-5">
      {/* "Report" is a tab name, not a document title. On paper the report
          brings its own header, so the screen title stays on the screen. */}
      <header
        data-masthead
        className="screen-only flex items-end justify-between gap-3 border-b border-line pb-3"
      >
        <div className="min-w-0">
          <h1 className="stamp text-display font-bold text-ink">{title}</h1>
          {status && (
            <p className="num mt-1.5 text-small text-ink-muted">{status}</p>
          )}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </header>
      {children}
    </div>
  );
}
