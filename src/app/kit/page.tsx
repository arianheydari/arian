"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { LoadBar } from "@/components/ui/LoadBar";
import { PlateLegend } from "@/components/ui/PlateLegend";
import { Screen } from "@/components/ui/Screen";
import { Sheet } from "@/components/ui/Sheet";
import { Stepper } from "@/components/ui/Stepper";
import { RestTimer, type Rest } from "@/components/SessionLog";
import { formatLoadout } from "@/lib/load";

/** One shared scale, the way a real list of sets is drawn. */
const BAR_ROWS = [
  { name: "Weighted Pull-up", body: 82, added: 20 },
  { name: "Weighted Pull-up", body: 82, added: 37.5 },
  { name: "Weighted Dip", body: 82, added: -15 },
  { name: "Push-up", body: 53.3, added: 0 },
];

/**
 * Every base component and every colour, on one screen, so the tokens, tap
 * targets and contrast can be checked on the real phone they are used on.
 *
 * It started as a Sprint 0 scratch page that was meant to be deleted, and it
 * ships instead: it is reached from Settings, not from the tab bar, because
 * it is a reference and not a destination. The demo data here is deliberately
 * heavier and more varied than a first week of real logging, since a swatch
 * card that only shows what you already have shows nothing.
 *
 * The rule that keeps it honest: nothing on this page may be built here. Every
 * mark is the shipped component, so the page cannot drift into a prettier
 * fiction than the app.
 */
/**
 * A rest that started `secondsAgo` before `from`, against a 90 second target:
 * 35 is mid-rest, 105 is well past it. Both states, on one page.
 */
const demoRest = (from: number, secondsAgo: number): Rest => ({
  startedAt: from - secondsAgo * 1000,
  target: 90,
  fired: secondsAgo >= 90,
});

export default function KitPage() {
  const [addedKg, setAddedKg] = useState(20);
  const [reps, setReps] = useState(5);
  const [sheetOpen, setSheetOpen] = useState(false);
  /* Read once, in an initialiser. A render may not read a clock. */
  const [mounted] = useState(() => Date.now());
  const [counting, setCounting] = useState<Rest>(() => demoRest(mounted, 35));
  const [overrun, setOverrun] = useState<Rest>(() => demoRest(mounted, 105));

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

      {/* The signature. If this reads wrong on a phone, the whole direction
          reads wrong, so it is checked here before anything else. */}
      <Card title="Load bars">
        <div className="flex flex-col gap-4">
          {/* The same key the app ships in Settings, not a second copy of it.
              If the two ever disagree, one of them is lying. */}
          <PlateLegend />

          <ul className="flex flex-col gap-3">
            {BAR_ROWS.map((r, i) => (
              <li key={i} className="flex flex-col gap-1.5">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-small font-medium text-ink">{r.name}</span>
                  <span className="stamp text-small font-semibold text-ink">
                    {Math.round((r.body + r.added) * 10) / 10} kg
                  </span>
                </span>
                <LoadBar body={r.body} added={r.added} max={119.5} />
                <span className="num text-micro text-ink-muted">
                  {r.added > 0
                    ? `${r.body} body + ${formatLoadout(r.added)}`
                    : r.added < 0
                      ? `${r.body} body − ${-r.added} band`
                      : `${r.body} body, no plate`}
                </span>
              </li>
            ))}
          </ul>

          <p className="text-small text-ink-muted">
            Colour is the plate you would hang on the belt, so the bar tells you
            the loadout before you read the number.
          </p>
        </div>
      </Card>

      <Card title="Numbers">
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-small text-ink-muted">Total load</dt>
            <dd className="stamp text-h1 font-semibold text-ink">94.2 kg</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Estimated 1RM</dt>
            <dd className="stamp text-h1 font-semibold text-ink">109.9 kg</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Change</dt>
            <dd className="stamp text-h1 font-semibold text-positive">+8.4 kg</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Consistency</dt>
            <dd className="stamp text-h1 font-semibold text-negative">+1.4 days</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Record</dt>
            <dd className="stamp text-h1 font-semibold text-record">118.0 kg</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Caution</dt>
            <dd className="stamp text-h1 font-semibold text-warn">6.4 days</dd>
          </div>
        </dl>
      </Card>

      {/* Both states of the shipped timer. onFire marks the rest rung without
          sounding it: the bell is a real side effect and a reference page has
          no business ringing one. */}
      <Card title="Rest timer">
        <div className="flex flex-col gap-3">
          <RestTimer
            rest={counting}
            onFire={() => setCounting((r) => ({ ...r, fired: true }))}
            onNudge={(d) =>
              setCounting((r) => ({ ...r, target: Math.max(0, r.target + d) }))
            }
            onReset={() => setCounting(demoRest(mounted, 35))}
            onDismiss={() => setCounting(demoRest(mounted, 35))}
          />
          <RestTimer
            rest={overrun}
            onFire={() => setOverrun((r) => ({ ...r, fired: true }))}
            onNudge={(d) =>
              setOverrun((r) => ({ ...r, target: Math.max(0, r.target + d) }))
            }
            onReset={() => setOverrun(demoRest(mounted, 105))}
            onDismiss={() => setOverrun(demoRest(mounted, 105))}
          />
        </div>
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
