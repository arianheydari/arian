import type { Slot } from "@/lib/types";

/* =========================================================================
   Where I am in the loop.

   PLAN.md section 3: the program is a repeating loop, not a weekday
   schedule, and the app tracks position in that loop. The Today screen said
   that in words. This says it in shape, so the answer arrives before the
   sentence is read.

   It borrows the cycle ribbon's marks on purpose: a filled square is work, a
   hollow circle is rest. One visual language for the loop, on the screen and
   in the report.

   The text beside it carries the same fact, so this is hidden from a screen
   reader rather than read out twice.
   ========================================================================= */

export function SlotStrip({
  slots,
  activeOrder,
}: {
  slots: Slot[];
  /** The slot that is next, or the one being logged. */
  activeOrder: number | null;
}) {
  const ordered = [...slots].sort((a, b) => a.order - b.order);

  return (
    <div aria-hidden className="flex items-center gap-1.5">
      {ordered.map((s) => {
        const on = s.order === activeOrder;
        if (s.kind === "rest") {
          return (
            <span
              key={s.order}
              data-slot-mark="rest"
              className="h-1.5 w-1.5 rounded-full bg-line-strong"
            />
          );
        }
        return (
          <span
            key={s.order}
            data-slot-mark={on ? "active" : "work"}
            className={
              on
                ? "h-2.5 w-2.5 rounded-[3px] bg-accent ring-2 ring-accent-soft"
                : "h-2.5 w-2.5 rounded-[3px] bg-line-strong"
            }
          />
        );
      })}
    </div>
  );
}
