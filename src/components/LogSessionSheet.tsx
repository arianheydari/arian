"use client";

import { CheckCircle, SkipForward } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { Stepper } from "@/components/ui/Stepper";
import { CATEGORY_LABEL, type Program, type Session } from "@/lib/types";
import { nextUp, positionForSlot, workSlots } from "@/lib/cycle";
import { fromDateInput, toDateInput } from "@/lib/date";
import { addSession } from "@/lib/queries";

/* =========================================================================
   One sheet, two callers. Today opens it to train out of order; History opens
   it to add a workout that was never logged. Both are the same act: pick a
   work slot, pick a date, save. The cycle engine decides the cycle number, so
   a backdated session can never rewind the loop.

   Mounted only while open, so its fields start fresh every time.
   ========================================================================= */

export function LogSessionSheet({
  program,
  sessions,
  defaultKg,
  title = "Log session",
  onClose,
  onSaved,
}: {
  program: Program;
  sessions: Session[];
  defaultKg: number;
  title?: string;
  onClose: () => void;
  /** Given the new session id. History uses it to open the session for sets. */
  onSaved?: (id: string) => void;
}) {
  const work = workSlots(program.slots);
  const next = nextUp(program.slots, sessions);

  const [slotOrder, setSlotOrder] = useState<number | null>(null);
  const [date, setDate] = useState(toDateInput(new Date()));
  const [kg, setKg] = useState(defaultKg);

  // The override never leaves the loop: it only picks a different work slot.
  const chosen = slotOrder ?? next?.slotOrder ?? work[0]?.order ?? null;
  const position =
    chosen === null ? null : positionForSlot(program.slots, sessions, chosen);
  const chosenSlot = program.slots.find((s) => s.order === chosen) ?? null;

  const save = async (status: Session["status"]) => {
    if (!position) return;
    const id = await addSession(
      {
        programId: program.id,
        cycleNumber: position.cycleNumber,
        slotOrder: position.slotOrder,
        date: fromDateInput(date),
        bodyweightKg: kg,
        note: "",
        status,
      },
      program.slots,
    );
    onClose();
    onSaved?.(id);
  };

  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <span className="text-small font-medium text-ink">Slot</span>
          <ul className="flex flex-col gap-1">
            {work.map((s) => {
              const on = s.order === chosen;
              return (
                <li key={s.order}>
                  <button
                    type="button"
                    data-pick={s.order}
                    aria-pressed={on}
                    onClick={() => setSlotOrder(s.order)}
                    className={`no-select flex min-h-[var(--tap)] w-full items-center justify-between rounded-sm border px-3 text-left ${
                      on
                        ? "border-accent bg-accent-soft text-ink"
                        : "border-line-strong bg-surface text-ink-muted"
                    }`}
                  >
                    <span className="text-body font-medium">
                      {s.label}
                      {s.category ? ` — ${CATEGORY_LABEL[s.category]}` : ""}
                    </span>
                    {on && position && (
                      <span className="num text-small">
                        cycle {position.cycleNumber}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-small text-ink-muted">
            Defaults to what is next. Pick another slot to train out of order.
          </p>
        </div>

        <Input
          label="Date"
          id="session-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          hint="Backdating is allowed. It never rewinds the loop."
        />

        <Stepper
          label="Bodyweight"
          value={kg}
          step={0.1}
          min={0}
          suffix="kg"
          onChange={setKg}
        />

        <Button
          full
          size="lg"
          icon={<CheckCircle size={18} weight="bold" />}
          onClick={() => save("done")}
          disabled={!chosenSlot}
        >
          Log session
        </Button>
        <Button
          full
          variant="ghost"
          icon={<SkipForward size={16} weight="bold" />}
          onClick={() => save("skipped")}
          disabled={!chosenSlot}
        >
          Mark skipped
        </Button>
      </div>
    </Sheet>
  );
}
