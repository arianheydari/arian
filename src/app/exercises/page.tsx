"use client";

import { useQuery } from "@/lib/useQuery";
import { ArrowCounterClockwise, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { LoadingScreen } from "@/components/ui/Loading";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Stepper } from "@/components/ui/Stepper";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  type Category,
  type Exercise,
  type Measure,
} from "@/lib/types";
import {
  addExercise,
  getExercises,
  setArchived,
  updateExercise,
  type ExerciseDraft,
} from "@/lib/queries";

const BLANK: ExerciseDraft = {
  name: "",
  category: "pull",
  measure: "reps",
  bodyweightFactor: 1,
  targetLow: null,
  targetHigh: null,
  incrementKg: 2.5,
  restTargetSeconds: 90,
};

/** "Weighted Pull-up" is body plus plate. The factor is how much body counts. */
function meta(e: Exercise) {
  const unit = e.measure === "reps" ? "reps" : "seconds";
  const body =
    e.bodyweightFactor === 0
      ? "no bodyweight"
      : `body ×${e.bodyweightFactor.toFixed(2)}`;
  const range =
    e.targetLow !== null && e.targetHigh !== null
      ? ` · ${e.targetLow}–${e.targetHigh}`
      : "";
  return `${unit} · ${body}${range} · ${e.restTargetSeconds}s rest`;
}

export default function Page() {
  // The active list is the picker path: archived exercises must not appear.
  const active = useQuery(() => getExercises(), [], ["exercises"]);
  const archived = useQuery(
    () => getExercises({ includeArchived: true }).then((all) => all.filter((e) => e.archived)),
    [],
    ["exercises"],
  );

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExerciseDraft>(BLANK);

  const startNew = () => {
    setEditingId(null);
    setDraft(BLANK);
    setOpen(true);
  };

  const startEdit = (e: Exercise) => {
    setEditingId(e.id);
    setDraft({
      name: e.name,
      category: e.category,
      measure: e.measure,
      bodyweightFactor: e.bodyweightFactor,
      targetLow: e.targetLow,
      targetHigh: e.targetHigh,
      incrementKg: e.incrementKg,
      restTargetSeconds: e.restTargetSeconds,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!draft.name.trim()) return;
    if (editingId) await updateExercise(editingId, draft);
    else await addExercise(draft);
    setOpen(false);
  };

  const archive = async () => {
    if (!editingId) return;
    await setArchived(editingId, true);
    setOpen(false);
  };

  if (!active || !archived) return <LoadingScreen title="Exercises" />;

  // Grouped so the list reads as a training plan, not a flat dump.
  const groups = CATEGORIES.map((c) => ({
    category: c,
    items: active.filter((e) => e.category === c),
  })).filter((g) => g.items.length > 0);

  return (
    <Screen
      title="Exercises"
      status={
        <>
          {active.length} in the picker
          {archived.length > 0 ? `, ${archived.length} archived` : ""}
        </>
      }
    >
      <Button full icon={<Plus size={18} weight="bold" />} onClick={startNew}>
        Add exercise
      </Button>

      {active.length === 0 && (
        <EmptyState
          title="No exercises"
          body="Keep grips separate: a chin-up is not a pull-up."
        />
      )}

      {groups.map((g) => (
        <section key={g.category} className="flex flex-col gap-2">
          <h2 className="label">
            {CATEGORY_LABEL[g.category]}
          </h2>
          <ul data-list="active" className="flex flex-col">
            {g.items.map((e) => (
              <li
                key={e.id}
                className="border-b border-line first:border-t first:border-line"
              >
                <button
                  type="button"
                  onClick={() => startEdit(e)}
                  className="flex min-h-[var(--tap-lg)] w-full flex-col items-start justify-center gap-0.5 py-2 text-left active:bg-sunken"
                >
                  <span className="text-body font-medium text-ink">{e.name}</span>
                  <span className="num text-small text-ink-muted">{meta(e)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {archived.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="label">
            Archived
          </h2>
          <ul
            data-list="archived"
            className="overflow-hidden rounded-md border border-dashed border-line-strong"
          >
            {archived.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 last:border-b-0"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-body text-ink-muted">{e.name}</span>
                  <span className="num text-small text-ink-muted">{meta(e)}</span>
                </div>
                <Button
                  variant="secondary"
                  icon={<ArrowCounterClockwise size={16} weight="bold" />}
                  onClick={() => setArchived(e.id, false)}
                >
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? "Edit exercise" : "New exercise"}
      >
        <div className="flex flex-col gap-5">
          <Input
            label="Name"
            id="exercise-name"
            value={draft.name}
            autoFocus={!editingId}
            onChange={(ev) => setDraft({ ...draft, name: ev.target.value })}
            hint="Grip variations are separate exercises."
          />

          <Segmented<Category>
            label="Category"
            value={draft.category}
            options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
            onChange={(category) => setDraft({ ...draft, category })}
          />

          <Segmented<Measure>
            label="Measured in"
            value={draft.measure}
            options={[
              { value: "reps", label: "Reps" },
              { value: "seconds", label: "Seconds" },
            ]}
            onChange={(measure) => setDraft({ ...draft, measure })}
          />

          <div className="flex flex-col gap-2">
            <Stepper
              label="Bodyweight factor"
              value={draft.bodyweightFactor}
              step={0.05}
              min={0}
              max={1}
              suffix="×"
              onChange={(bodyweightFactor) => setDraft({ ...draft, bodyweightFactor })}
            />
            <p className="text-small text-ink-muted">
              How much of your bodyweight the lift carries. 1.00 pull-up and dip,
              0.65 push-up, 0 machine. You can type the number.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {/* One per row, not two across. A Stepper is a field between two
                tap targets, and two of them on a 375 px screen squeezed the
                field until the number itself had no width left — the suffix
                showed and the value did not. A number you cannot read is not
                a control. */}
            <Stepper
              label="Target from"
              value={draft.targetLow ?? 0}
              step={1}
              min={0}
              suffix={draft.measure === "reps" ? "reps" : "s"}
              onChange={(targetLow) =>
                setDraft({ ...draft, targetLow: targetLow || null })
              }
            />
            <Stepper
              label="Target to"
              value={draft.targetHigh ?? 0}
              step={1}
              min={0}
              suffix={draft.measure === "reps" ? "reps" : "s"}
              onChange={(targetHigh) =>
                setDraft({ ...draft, targetHigh: targetHigh || null })
              }
            />
            <p className="text-small text-ink-muted">
              The range this lift works in. Hit the top of it twice at the same
              weight and the log asks for more. Leave both at zero for no target.
            </p>
          </div>

          <Stepper
            label="Weight step"
            value={draft.incrementKg}
            step={1.25}
            min={0}
            suffix="kg"
            onChange={(incrementKg) => setDraft({ ...draft, incrementKg })}
          />

          <div className="flex flex-col gap-2">
            <Stepper
              label="Rest target"
              value={draft.restTargetSeconds}
              step={15}
              min={0}
              suffix="s"
              onChange={(restTargetSeconds) =>
                setDraft({ ...draft, restTargetSeconds })
              }
            />
            <p className="text-small text-ink-muted">
              Zero means the timer just counts up, with no alert.
            </p>
          </div>

          <Button full size="lg" onClick={save} disabled={!draft.name.trim()}>
            {editingId ? "Save" : "Add exercise"}
          </Button>

          {editingId && (
            <Button full variant="danger" onClick={archive}>
              Archive
            </Button>
          )}
        </div>
      </Sheet>
    </Screen>
  );
}
