import { cn } from "@/lib/cn";
import { formatLoadout, plateColor, platesFor } from "@/lib/load";

/* =========================================================================
   The signature mark of this app.

   PLAN.md section 1: "weighted calisthenics load = my body + the plate. Any
   app that only tracks the plate is lying to me." This is that sentence, in
   a shape small enough to sit on every row that carries a load.

   The grey mass is the body I carry anyway. Everything to the right of it is
   the iron, drawn in competition plate colours — red 25, blue 20, yellow 15,
   green 10, white 5, chrome 1.25 — heaviest first, which is how a belt is
   loaded. So the bar is not a percentage of something; it is the plates I
   would pick up. Read it once and you know the loadout without a digit.

   Band assistance is negative weight, so it is drawn as a hatched notch bitten
   back out of the end rather than as a colour of its own: a band is not a
   third thing, it is the plate with its sign reversed. A hatch is also the
   only mark here that survives a black and white print.

   Every bar in a list shares one scale, so the rows read against each other.
   A bar that always filled its track would say nothing.
   ========================================================================= */

/** Below this a segment is a smear rather than a plate, so it gets a floor. */
const MIN_SEG_PX = 3;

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

  const plates = platesFor(added);

  const label =
    added === 0
      ? `${total} kg, all bodyweight`
      : added > 0
        ? `${total} kg: ${body} kg body plus ${added} kg of plate — ${formatLoadout(added)}`
        : `${total} kg: ${body} kg body less ${Math.abs(added)} kg of band`;

  return (
    <div
      role="img"
      aria-label={label}
      data-load-bar
      data-loadout={added > 0 ? formatLoadout(added) : undefined}
      className={cn(
        // Tall enough that a plate colour reads as a colour. At the old 6px a
        // 2.5 kg segment was a smear and the whole idea died on a phone.
        "flex h-2 w-full gap-px overflow-hidden rounded-[3px] bg-sunken",
        muted && "opacity-40",
        className,
      )}
    >
      {/* The mass lands first. Everything after it is what I added on top. */}
      <div
        className="h-full rounded-l-[3px] bg-load-body"
        style={{ width: pct(Math.min(body, total)) }}
      />

      {plates.map((p, i) => (
        <div
          key={`${p}-${i}`}
          className="h-full last:rounded-r-[3px]"
          style={{
            width: pct(p),
            minWidth: MIN_SEG_PX,
            background: plateColor(p),
            // Heaviest first, each one a beat behind the mass, so the bar
            // loads the way the belt does.
            animationDelay: `${140 + i * 70}ms`,
          }}
        />
      ))}

      {/* A band is negative weight, so it is a bite taken back out of the
          mass. Hatching says "this much was taken away" at any bar height,
          and it is the one mark here that also survives a mono print. */}
      {added < 0 && (
        <div
          className="h-full rounded-r-[3px]"
          style={{
            width: pct(-added),
            minWidth: MIN_SEG_PX,
            animationDelay: "140ms",
            backgroundImage:
              "repeating-linear-gradient(-45deg, transparent 0 3px, var(--color-load-body) 3px 5px)",
          }}
        />
      )}
    </div>
  );
}
