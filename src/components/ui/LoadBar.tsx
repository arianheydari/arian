import { cn } from "@/lib/cn";

/* =========================================================================
   The signature mark of this app.

   PLAN.md section 1: "weighted calisthenics load = my body + the plate. Any
   app that only tracks the plate is lying to me." That sentence had a picture
   in the report charts and nowhere else. This is that picture, small enough
   to sit on every row that carries a load.

   Muted grey is the mass I carry anyway. Accent is the plate on top of it.
   Band assistance is negative weight, so it is drawn as an outlined piece
   taken back off the end rather than as a second colour: the band is not a
   third thing, it is the plate with its sign reversed.

   Every bar in a list shares one scale, so the rows read against each other.
   A bar that always filled its track would say nothing.
   ========================================================================= */

export function LoadBar({
  body,
  added,
  max,
  muted = false,
  className,
}: {
  /** bodyweightKg × the exercise's bodyweight factor. Never negative. */
  body: number;
  /** The plate. Negative is band assistance. */
  added: number;
  /** The largest load in the list this bar belongs to. Sets the scale. */
  max: number;
  /** A warm-up. It happened, but it is not work, so it does not shout. */
  muted?: boolean;
  className?: string;
}) {
  const total = body + added;
  // The track has to hold the longest thing drawn, including a band notch.
  const span = Math.max(max, body, total, 1);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / span) * 100))}%`;

  const label =
    added === 0
      ? `${total} kg, all bodyweight`
      : added > 0
        ? `${total} kg: ${body} kg body plus ${added} kg plate`
        : `${total} kg: ${body} kg body less ${Math.abs(added)} kg of band`;

  return (
    <div
      role="img"
      aria-label={label}
      data-load-bar
      className={cn(
        "flex h-1.5 w-full gap-px overflow-hidden rounded-[3px] bg-sunken",
        muted && "opacity-40",
        className,
      )}
    >
      <div
        className="h-full rounded-l-[3px] bg-load-body"
        style={{ width: pct(Math.min(body, total)) }}
      />
      {added > 0 && (
        <div className="h-full rounded-r-[3px] bg-load-added" style={{ width: pct(added) }} />
      )}
      {added < 0 && (
        <div
          className="h-full rounded-r-[3px] border border-dashed border-accent"
          style={{ width: pct(-added) }}
        />
      )}
    </div>
  );
}
