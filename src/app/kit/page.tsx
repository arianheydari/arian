"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Screen } from "@/components/ui/Screen";
import { Sheet } from "@/components/ui/Sheet";
import { Stepper } from "@/components/ui/Stepper";

/**
 * Sprint 0 verification surface. Renders every base component so the tokens,
 * tap targets and contrast can be checked on a real phone. Not linked from
 * the tab bar. This page goes away once the real screens exist.
 */
export default function KitPage() {
  const [addedKg, setAddedKg] = useState(20);
  const [reps, setReps] = useState(5);
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <Screen title="Component kit">
      <Card title="Buttons">
        <div className="flex flex-col gap-3">
          <Button full size="lg">
            Start session
          </Button>
          <Button full variant="secondary">
            Copy last session
          </Button>
          <div className="flex gap-3">
            <Button variant="ghost">Skip</Button>
            <Button variant="danger">Delete set</Button>
            <Button disabled>Disabled</Button>
          </div>
        </div>
      </Card>

      <Card title="Steppers">
        <div className="flex flex-col gap-5">
          <Stepper
            label="Added weight"
            value={addedKg}
            onChange={setAddedKg}
            step={2.5}
            suffix="kg"
            ghost="17.5"
          />
          <Stepper
            label="Reps"
            value={reps}
            onChange={setReps}
            step={1}
            min={0}
            ghost="6"
          />
          <p className="text-small text-ink-muted">
            Added weight goes below zero. That is how band assistance is stored.
          </p>
        </div>
      </Card>

      <Card title="Inputs">
        <div className="flex flex-col gap-5">
          <Input
            label="Bodyweight"
            inputMode="decimal"
            suffix="kg"
            ghost="74.2"
            hint="Grey number is your last logged bodyweight."
          />
          <Input
            label="Session note"
            placeholder="Felt heavy on set three"
            hint="Optional."
          />
          <Input label="RPE" inputMode="numeric" error="Must be between 1 and 10." />
        </div>
      </Card>

      <Card title="Numbers">
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-small text-ink-muted">Total load</dt>
            <dd className="num text-h1 text-ink">94.2 kg</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Estimated 1RM</dt>
            <dd className="num text-h1 text-ink">109.9 kg</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Change</dt>
            <dd className="num text-h1 text-positive">+8.4 kg</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Consistency</dt>
            <dd className="num text-h1 text-negative">+1.4 days</dd>
          </div>
        </dl>
      </Card>

      <Card title="Sheet">
        <Button full variant="secondary" onClick={() => setSheetOpen(true)}>
          Open bottom sheet
        </Button>
      </Card>

      <EmptyState
        title="Empty state"
        body="Used on every screen that has no data yet."
        action={<Button variant="secondary">Add the first one</Button>}
      />

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Add a set">
        <div className="flex flex-col gap-5">
          <Stepper
            label="Added weight"
            value={addedKg}
            onChange={setAddedKg}
            step={2.5}
            suffix="kg"
          />
          <Stepper label="Reps" value={reps} onChange={setReps} min={0} />
          <Button full size="lg" onClick={() => setSheetOpen(false)}>
            Save set
          </Button>
        </div>
      </Sheet>
    </Screen>
  );
}
