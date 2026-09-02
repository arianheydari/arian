import { PLATES, plateColor } from "@/lib/load";

/* =========================================================================
   The key to the load bar.

   The bar is the only mark in this app that carries meaning in colour, and
   nothing anywhere said what the colours were. The code is the one every gym
   on earth already uses, which is a fine assumption at a meet and a useless
   one on a phone at seven in the morning.

   Two decisions.

   The swatches are drawn as bar segments — same height, same 3px corner — not
   as dots or squares. A key should look like a piece of the thing it explains
   so the eye matches them without being told.

   And the body and the band come first, above the plates. The plate colours
   are the part that looks like it needs explaining, but the long segment every
   bar opens with is the one that actually gets misread: it is not a plate, it
   is you. The hatch at the end is the same story in reverse.
   ========================================================================= */

/** One bar segment, at the height it is drawn at in a real load bar. */
const SWATCH = "h-2 shrink-0 rounded-[3px]";

/**
 * Swatch width in px, tracking the plate's weight the way the bar does.
 * True proportion would put 1.25 kg at a two-pixel crumb, so the scale is
 * square-rooted: the order and the gaps survive, and the smallest chip is
 * still a colour you can name.
 */
function swatchWidth(kg: number) {
  const heaviest = PLATES[0];
  return `${Math.round(8 + 32 * Math.sqrt(kg / heaviest))}px`;
}

export function PlateLegend() {
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2.5">
        <li className="flex items-center gap-3">
          <i aria-hidden className={`${SWATCH} w-10 bg-load-body`} />
          <span className="text-small text-ink">
            You, for this lift
            <span className="text-ink-muted"> — every bar starts here</span>
          </span>
        </li>
        <li className="flex items-center gap-3">
          <i aria-hidden className={`${SWATCH} hatch w-10`} />
          <span className="text-small text-ink">
            Band
            <span className="text-ink-muted"> — weight taken back off</span>
          </span>
        </li>
      </ul>

      {/* Heaviest first, the order a belt is loaded and the order the bar
          draws them, so the row reads as the left-to-right of a real bar.

          The swatch is as wide as the plate is heavy, which is not decoration.
          The competition code gives 25 and 2.5 the same red, so at one width
          the two are the same chip and the key lies. In a real bar they are
          told apart by length — a long red block against a sliver — and that
          is the only thing that ever tells them apart, so the key has to
          carry it too. */}
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        {PLATES.map((p) => (
          <li key={p} className="flex items-center gap-2">
            <i
              aria-hidden
              className={SWATCH}
              style={{ background: plateColor(p), width: swatchWidth(p) }}
            />
            <span className="num text-small text-ink-muted">{p} kg</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
