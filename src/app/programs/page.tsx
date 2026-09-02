"use client";

import { useQuery } from "@/lib/useQuery";
import { ArrowDown, ArrowUp, Flag, Plus, Repeat, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { LoadingScreen } from "@/components/ui/Loading";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { SlotStrip } from "@/components/ui/SlotStrip";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  type Category,
  type Program,
  type Slot,
} from "@/lib/types";
import { cyclesCompleted, nextUp, plannedCycleLength } from "@/lib/cycle";
import { formatDate, fromDateInput, toDateInput } from "@/lib/date";
import {
  createProgram,
  finishProgram,
  getPrograms,
  getSessionsForProgram,
  updateProgram,
} from "@/lib/queries";

/* Slot `order` values are stable identities, never renumbered. Reordering
   swaps two orders; removing one leaves a gap. That stops a mid-program edit
   from silently moving where past sessions sat in the loop. */

type SlotDraft = { label: string; kind: Slot["kind"]; category: Category | null };

function slotSummary(s: Slot) {
  if (s.kind === "rest") return "Rest";
  return s.category ? CATEGORY_LABEL[s.category] : "Work";
}

export default function Page() {
  const programs = useQuery(() => getPrograms(), []);
  const active = programs?.find((p) => p.status === "active") ?? null;
  const sessions = useQuery(
    () => (active ? getSessionsForProgram(active.id) : Promise.resolve([])),
    [active?.id],
  );

  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(toDateInput(new Date()));
  const [targetCycles, setTargetCycles] = useState("");

  const [slotOpen, setSlotOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<number | null>(null);
  const [slot, setSlot] = useState<SlotDraft>({
    label: "",
    kind: "work",
    category: "pull",
  });

  const [finishOpen, setFinishOpen] = useState(false);
  const [endDate, setEndDate] = useState(toDateInput(new Date()));

  const create = async () => {
    if (!name.trim()) return;
    const target = Number.parseInt(targetCycles, 10);
    await createProgram({
      name,
      startDate: fromDateInput(startDate),
      targetCycles: Number.isFinite(target) && target > 0 ? target : null,
    });
    setName("");
    setTargetCycles("");
    setNewOpen(false);
  };

  const writeSlots = (p: Program, slots: Slot[]) =>
    updateProgram(p.id, { slots: [...slots].sort((a, b) => a.order - b.order) });

  const move = (p: Program, order: number, delta: number) => {
    const list = [...p.slots].sort((a, b) => a.order - b.order);
    const i = list.findIndex((s) => s.order === order);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    // Swap the order values, so each slot keeps its own label and kind.
    const held = list[i].order;
    list[i] = { ...list[i], order: list[j].order };
    list[j] = { ...list[j], order: held };
    return writeSlots(p, list);
  };

  const openSlot = (s: Slot | null) => {
    setEditingOrder(s?.order ?? null);
    setSlot(
      s
        ? { label: s.label, kind: s.kind, category: s.category }
        : {
            label: `Day ${(active?.slots.length ?? 0) + 1}`,
            kind: "work",
            category: "pull",
          },
    );
    setSlotOpen(true);
  };

  const saveSlot = async () => {
    if (!active || !slot.label.trim()) return;
    const category = slot.kind === "rest" ? null : slot.category;
    const next =
      editingOrder === null
        ? [
            ...active.slots,
            {
              order: Math.max(0, ...active.slots.map((s) => s.order)) + 1,
              label: slot.label.trim(),
              kind: slot.kind,
              category,
            },
          ]
        : active.slots.map((s) =>
            s.order === editingOrder
              ? { ...s, label: slot.label.trim(), kind: slot.kind, category }
              : s,
          );
    await writeSlots(active, next);
    setSlotOpen(false);
  };

  const removeSlot = async () => {
    if (!active || editingOrder === null) return;
    await writeSlots(
      active,
      active.slots.filter((s) => s.order !== editingOrder),
    );
    setSlotOpen(false);
  };

  if (!programs || !sessions) return <LoadingScreen title="Programs" />;

  const next = active ? nextUp(active.slots, sessions) : null;
  const done = active ? cyclesCompleted(active.slots, sessions) : 0;
  const past = programs.filter((p) => p.status === "finished");
  const ordered = active ? [...active.slots].sort((a, b) => a.order - b.order) : [];

  const arrow =
    "no-select flex h-[var(--tap)] w-[var(--tap)] items-center justify-center rounded-sm " +
    "text-ink-muted active:bg-sunken disabled:opacity-25 disabled:pointer-events-none";

  return (
    <Screen
      title="Programs"
      status={
        active
          ? `${active.name} · cycle ${next?.cycleNumber ?? 1}`
          : "No program running"
      }
      aside={
        active ? <SlotStrip slots={active.slots} activeOrder={next?.slotOrder ?? null} /> : undefined
      }
    >
      {!active && (
        <>
          <Button
            full
            icon={<Plus size={18} weight="bold" />}
            onClick={() => setNewOpen(true)}
          >
            New program
          </Button>
          {programs.length === 0 && (
            <EmptyState
              title="No program yet"
              body="A program is a repeating loop of work and rest days, not a weekday schedule. Start one to see what is next."
            />
          )}
        </>
      )}

      {active && (
        <Card title="The loop">
          <p data-summary className="text-small text-ink-muted">
            Started {formatDate(active.startDate)} ·{" "}
            <span className="num">{done}</span> cycle{done === 1 ? "" : "s"} done
            {active.targetCycles ? (
              <> of <span className="num">{active.targetCycles}</span></>
            ) : null}{" "}
            · <span className="num">{plannedCycleLength(active.slots)}</span>-day loop
          </p>

          {/* The loop drawn as a loop. A rail down the left with a node per
              slot, square for work and small for rest, closing on a "repeats"
              cap. Five separate boxes read as a settings form; this reads as
              the thing the program actually is. */}
          <ul data-list="slots" className="mt-4 flex flex-col">
            {ordered.map((s, i) => {
              const isNext = next?.slotOrder === s.order;
              const rest = s.kind === "rest";
              return (
                <li key={s.order} data-slot={s.order} className="flex items-stretch gap-3">
                  <span aria-hidden className="relative flex w-3 shrink-0 justify-center">
                    <span
                      className={`absolute w-px bg-line-strong ${
                        i === 0
                          ? "bottom-0 top-1/2"
                          : i === ordered.length - 1
                            ? "bottom-1/2 top-0"
                            : "inset-y-0"
                      }`}
                    />
                    <span
                      className={`absolute top-1/2 -translate-y-1/2 ring-4 ring-surface ${
                        rest
                          ? "h-1.5 w-1.5 rounded-full bg-line-strong"
                          : isNext
                            ? "h-2.5 w-2.5 rounded-[3px] bg-accent"
                            : "h-2.5 w-2.5 rounded-[3px] bg-ink-faint"
                      }`}
                    />
                  </span>

                  <span
                    className={`flex flex-1 items-center gap-2 border-b border-line ${
                      isNext ? "rounded-sm bg-accent-soft" : ""
                    }`}
                  >
                  <button
                    type="button"
                    onClick={() => openSlot(s)}
                    className="flex min-h-[var(--tap)] flex-1 flex-col items-start justify-center text-left"
                  >
                    <span className="text-body font-medium text-ink">{s.label}</span>
                    {/* A rest slot used to be drawn fainter. The word "Rest"
                        already says it, and a second grey did not clear the
                        contrast a real label needs. */}
                    <span className="text-small text-ink-muted">{slotSummary(s)}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${s.label} up`}
                    disabled={i === 0}
                    onClick={() => move(active, s.order, -1)}
                    className={arrow}
                  >
                    <ArrowUp size={18} weight="bold" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${s.label} down`}
                    disabled={i === ordered.length - 1}
                    onClick={() => move(active, s.order, 1)}
                    className={arrow}
                  >
                    <ArrowDown size={18} weight="bold" />
                  </button>
                  </span>
                </li>
              );
            })}
          </ul>

          {/* The cap that makes it a loop rather than a list. */}
          <p className="mt-2 flex items-center gap-3 text-micro font-semibold uppercase tracking-[0.08em] text-ink-muted">
            <span aria-hidden className="flex w-3 shrink-0 justify-center">
              <Repeat size={14} weight="bold" />
            </span>
            Then it repeats
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <Button
              full
              variant="secondary"
              icon={<Plus size={16} weight="bold" />}
              onClick={() => openSlot(null)}
            >
              Add slot
            </Button>
            <Button
              full
              variant="ghost"
              icon={<Flag size={16} weight="bold" />}
              onClick={() => {
                setEndDate(toDateInput(new Date()));
                setFinishOpen(true);
              }}
            >
              Finish program
            </Button>
          </div>

          <p className="mt-3 text-small text-ink-muted">
            Edit the loop whenever you like. Logged sessions keep the slot name
            they were saved with, so history never changes.
          </p>
        </Card>
      )}

      {past.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-micro font-semibold uppercase text-ink-muted">
            Finished
          </h2>
          <ul
            data-list="finished"
            className="overflow-hidden rounded-lg border border-line bg-surface shadow-card"
          >
            {past.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-0.5 border-b border-line px-4 py-3 last:border-b-0"
              >
                <span className="text-body font-medium text-ink">{p.name}</span>
                <span className="num text-small text-ink-muted">
                  {formatDate(p.startDate)} – {p.endDate ? formatDate(p.endDate) : "—"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Sheet open={newOpen} onClose={() => setNewOpen(false)} title="New program">
        <div className="flex flex-col gap-5">
          <Input
            label="Name"
            id="program-name"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            hint="Starts with the default loop: Pull, Rest, Push, Legs, Rest."
          />
          <Input
            label="Start date"
            id="program-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="Target cycles"
            id="program-target"
            type="number"
            inputMode="numeric"
            min={1}
            value={targetCycles}
            onChange={(e) => setTargetCycles(e.target.value)}
            hint="Optional. Leave empty to end the program by date instead."
          />
          <Button full size="lg" onClick={create} disabled={!name.trim()}>
            Start program
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={slotOpen}
        onClose={() => setSlotOpen(false)}
        title={editingOrder === null ? "New slot" : "Edit slot"}
      >
        <div className="flex flex-col gap-5">
          <Input
            label="Label"
            id="slot-label"
            value={slot.label}
            onChange={(e) => setSlot({ ...slot, label: e.target.value })}
          />
          <Segmented<Slot["kind"]>
            label="Kind"
            value={slot.kind}
            options={[
              { value: "work", label: "Work" },
              { value: "rest", label: "Rest" },
            ]}
            onChange={(kind) => setSlot({ ...slot, kind })}
          />
          {slot.kind === "work" && (
            <Segmented<Category>
              label="Focus"
              value={slot.category ?? "pull"}
              options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
              onChange={(category) => setSlot({ ...slot, category })}
            />
          )}
          <Button full size="lg" onClick={saveSlot} disabled={!slot.label.trim()}>
            {editingOrder === null ? "Add slot" : "Save"}
          </Button>
          {editingOrder !== null && (
            <Button
              full
              variant="danger"
              icon={<Trash size={16} weight="bold" />}
              onClick={removeSlot}
            >
              Remove slot
            </Button>
          )}
        </div>
      </Sheet>

      <Sheet
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        title="Finish program"
      >
        <div className="flex flex-col gap-5">
          <p className="text-body text-ink-muted">
            <span className="num">{done}</span> cycle{done === 1 ? "" : "s"} completed
            over <span className="num">{sessions.length}</span> session
            {sessions.length === 1 ? "" : "s"}. Nothing is deleted. The program stays
            readable in the report.
          </p>
          <Input
            label="End date"
            id="program-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
          <Button
            full
            size="lg"
            onClick={async () => {
              if (!active) return;
              await finishProgram(active.id, fromDateInput(endDate));
              setFinishOpen(false);
            }}
          >
            Finish
          </Button>
        </div>
      </Sheet>
    </Screen>
  );
}
