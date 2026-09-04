"use client";

import { FIXED, useQuery } from "@/lib/useQuery";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  Check,
  Copy,
  Plus,
  SkipForward,
  Timer,
  Trash,
  Trophy,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { LoadBar } from "@/components/ui/LoadBar";
import { LoadingScreen } from "@/components/ui/Loading";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { SlotStrip } from "@/components/ui/SlotStrip";
import { Stepper } from "@/components/ui/Stepper";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  type Exercise,
  type Program,
  type Session,
} from "@/lib/types";
import {
  formatClock,
  formatCountdown,
  formatDate,
  fromDateInput,
  toDateInput,
} from "@/lib/date";
import { armRest, fireRest, releaseRest } from "@/lib/rest";
import {
  formatAdded,
  formatEffort,
  formatScore,
  scoreLabel,
  setScore,
  totalLoad,
} from "@/lib/load";
import { formatTarget, nextTarget } from "@/lib/progression";
import { prSetIdsForSession, type ScoredSet } from "@/lib/records";
import {
  appendSet,
  copySetsInto,
  deleteSession,
  deleteSet,
  getExercises,
  getSetsForSession,
  lastSetForExercise,
  previousSessionForSlot,
  updateSession,
  updateSet,
} from "@/lib/queries";

/* =========================================================================
   The logging screen. PLAN.md section 6: big buttons, thumb reachable, and
   nothing is ever lost. There is no save button in here. A set row is written
   the moment its exercise is picked, and every later change is written
   straight through. Closing the app mid-set loses nothing.
   ========================================================================= */

/** One shared empty map, so a render before the read lands does not hand a
    fresh object to everything downstream of it. */
const EMPTY_HISTORY: ReadonlyMap<string, ScoredSet[]> = new Map();

/* ------------------------------------------------------------- rest timer */

/** Keyed to the session, so finishing one and starting another does not
    inherit a stale clock. */
const restKey = (sessionId: string) => `arian.rest.${sessionId}`;

/** Older than this and a stored rest is history, not a clock. */
const STALE_AFTER_MS = 60 * 60 * 1000;

function readRest(sessionId: string): Rest | null {
  try {
    const raw = localStorage.getItem(restKey(sessionId));
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    // Anything that is not the shape written below is treated as absent. A
    // hand-edited or half-written value must not put NaN on the screen.
    if (
      typeof v !== "object" ||
      v === null ||
      typeof (v as Rest).startedAt !== "number" ||
      typeof (v as Rest).target !== "number" ||
      typeof (v as Rest).fired !== "boolean"
    ) {
      return null;
    }
    // A rest that started an hour ago is not a rest, it is a session that was
    // closed and reopened. Reading it back would greet you with a four-figure
    // overrun, which is noise dressed up as information.
    if (Date.now() - (v as Rest).startedAt > STALE_AFTER_MS) return null;
    return v as Rest;
  } catch {
    return null;
  }
}

function writeRest(sessionId: string, rest: Rest | null) {
  try {
    if (rest) localStorage.setItem(restKey(sessionId), JSON.stringify(rest));
    else localStorage.removeItem(restKey(sessionId));
  } catch {
    // Private mode, or storage full. The timer still runs for this visit.
  }
}

/* The three places the clock is read live out here rather than in the
   component, because reading a clock is not something a render may do. */

/** A rest that starts now. */
function restStartingNow(target: number): Rest {
  return { startedAt: Date.now(), target, fired: false };
}

/** Back to the top of the same target. */
function restRestarted(rest: Rest): Rest {
  return { ...rest, startedAt: Date.now(), fired: false };
}

/**
 * A nudge moves the finish line, not the start. If the new line is still
 * ahead, the bell is armed again; if the tap moved it into the past, the rest
 * is simply over and nothing rings.
 */
function restNudged(rest: Rest, deltaSeconds: number): Rest {
  // Floored at one nudge rather than at zero: zero is the "count up, no alert"
  // mode, and the buttons that could undo it are hidden in that mode. Six taps
  // on minus must not be able to strand the timer there.
  const target = Math.max(15, rest.target + deltaSeconds);
  const elapsed = (Date.now() - rest.startedAt) / 1000;
  return { ...rest, target, fired: elapsed >= target };
}

/** What the timer is, and what it is worth persisting. */
export type Rest = {
  /** Absolute epoch ms. Never a count of ticks: a throttled tab loses ticks,
      it cannot lose a timestamp. */
  startedAt: number;
  /** Seconds of rest to aim for. 0 means count up with no alert. */
  target: number;
  /** Whether the bell has already rung for this rest. Persisted, so a reload
      does not ring it a second time — and so a rest the app was killed
      during still rings, late, rather than being silently skipped. */
  fired: boolean;
};

/**
 * Counts down to the exercise's rest target, then keeps counting past it.
 *
 * Elapsed is always `Date.now()` minus a stored timestamp, so a backgrounded
 * tab, a locked phone or a reload reports the rest as late rather than
 * pretending it never ended. Every route back to the screen re-reads the
 * clock, because the one-second interval is the first thing a browser
 * throttles.
 */
export function RestTimer({
  rest,
  onFire,
  onNudge,
  onReset,
  onDismiss,
}: {
  rest: Rest;
  onFire: () => void;
  onNudge: (deltaSeconds: number) => void;
  onReset: () => void;
  onDismiss: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());

  /* The wake lock belongs to a rest that is on screen. Leaving the log screen
     mid-rest unmounts this, and without the release the lock would be held by
     a timer that no longer exists — and re-taken on every return to
     visibility, because a rest was still wanted. */
  useEffect(() => () => releaseRest(), []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, []);

  const elapsed = (now - rest.startedAt) / 1000;
  const left = rest.target - elapsed;
  const due = rest.target > 0 && left <= 0;

  useEffect(() => {
    if (due && !rest.fired) onFire();
  }, [due, rest.fired, onFire]);

  return (
    <div
      data-rest
      className="flex flex-col gap-2 rounded-md border border-line bg-surface px-4 py-2 shadow-card"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-small text-ink-muted">
          <Timer size={18} />
          Rest
        </span>

        {/* Warn is a state colour, and state colours are text only. Not gold:
            that is the record's and nothing else may wear it. */}
        <span
          data-rest-clock
          className={`num text-h1 ${due ? "stamp-in text-warn" : "text-ink"}`}
        >
          {rest.target > 0 ? formatCountdown(left) : formatClock(elapsed)}
        </span>

        <Button variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>

      <div className="flex items-center gap-2">
        {rest.target > 0 && (
          <>
            {/* For the day the target is wrong. The clock keeps running. */}
            <Button variant="ghost" onClick={() => onNudge(-15)}>
              −15s
            </Button>
            <Button variant="ghost" onClick={() => onNudge(15)}>
              +15s
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          className="ml-auto"
          icon={<ArrowCounterClockwise size={16} weight="bold" />}
          onClick={onReset}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}

/**
 * How long the typing has to stop before the note is written. Short enough
 * that leaving the screen normally never races it, long enough that a
 * sentence is one write rather than forty.
 */
const TYPING_SETTLES_MS = 400;

/**
 * Typing writes through to the database, the same as every number on this
 * screen. The value is held locally as well, so a slow round trip can never
 * swallow a keystroke.
 *
 * A keystroke is not a decision the way a tap on plus is, though, and a note
 * used to cost one write and one refetch per letter — enough, on gym signal,
 * to make the field stutter. So the write follows the typing rather than
 * riding it: once when it stops, at once on blur, and once more on the way
 * out, so nothing half typed is left behind.
 */
function useTypedThrough(initial: string, write: (value: string) => void) {
  const [value, setValue] = useState(initial);

  // Kept current after every render rather than during one, so a flush from
  // a timer or a blur always writes through the newest handler.
  const latestWrite = useRef(write);
  useEffect(() => {
    latestWrite.current = write;
  });

  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useRef(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (pending.current === null) return;
    const next = pending.current;
    pending.current = null;
    latestWrite.current(next);
  });

  // Closing the sheet is the last chance to save.
  useEffect(() => () => flush.current(), []);

  const onChange = (next: string) => {
    setValue(next);
    pending.current = next;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => flush.current(), TYPING_SETTLES_MS);
  };

  return { value, onChange, onBlur: () => flush.current() };
}

function SetNote({ setId, initial }: { setId: string; initial: string }) {
  const note = useTypedThrough(initial, (value) => updateSet(setId, { note: value }));
  return (
    <Input
      label="Set note"
      id="set-note"
      value={note.value}
      placeholder="Optional"
      onChange={(e) => note.onChange(e.target.value)}
      onBlur={note.onBlur}
    />
  );
}

export function SessionLog({
  session,
  program,
  nextLabel,
  onStartNext,
  onDone,
  title = "Today",
  showDate = false,
  onBack,
  onDeleted,
}: {
  session: Session;
  program: Program;
  /** What the loop says comes after this one. Null when there is no work slot. */
  nextLabel: string | null;
  onStartNext?: () => void;
  /** Ends the session and hands Today back to the summary. Today only:
      history is already finished, so there is nothing there to end. */
  onDone?: () => void;
  title?: string;
  /** History edits the date. Today's session is today, so it stays hidden. */
  showDate?: boolean;
  onBack?: () => void;
  onDeleted?: () => void;
}) {
  const sets = useQuery(() => getSetsForSession(session.id), [session.id], ["sets"]);
  // Archived exercises stay in the lookup: an old set must still read right.
  const all = useQuery(() => getExercises({ includeArchived: true }), [], ["exercises"]);
  const previous = useQuery(
    () => previousSessionForSlot(session.programId, session.slotOrder, session.id),
    [session.id, session.slotOrder],
    FIXED,
  );

  // Which sets in this session are records, and the scored history behind
  // them. Live, so correcting a bodyweight or a rep count re-reads the badges
  // straight away. One read answers both: the target below is computed from
  // the map this call was already building.
  const outlook = useQuery(
    () => prSetIdsForSession(session.id),
    [session.id],
    ["sets", "sessions", "exercises"],
  );
  const prIds = outlook?.prIds ?? null;
  const byExercise = outlook?.byExercise ?? EMPTY_HISTORY;

  const [sheet, setSheet] = useState<"picker" | "set" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  /* The one thing on this screen that was not written down. It lived in plain
     state, so navigating away or reloading lost it — the single exception to
     the promise at the top of this file. It is on the device now, keyed to the
     session, and read back here.

     Read in the initialiser rather than in an effect: both call sites key this
     component on the session id, so a different session is a different mount,
     and the first render always returns the loading screen anyway. */
  const [rest, setRest] = useState<Rest | null>(() => readRest(session.id));

  const putRest = (next: Rest | null) => {
    setRest(next);
    writeRest(session.id, next);
  };
  const note = useTypedThrough(session.note, (value) =>
    updateSession(session.id, { note: value }),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** The set that just became a record. Cleared when the next set is opened. */
  const [celebrate, setCelebrate] = useState<string | null>(null);

  const byId = new Map((all ?? []).map((e) => [e.id, e]));
  const editing = (sets ?? []).find((s) => s.id === editingId) ?? null;
  const editingExercise = editing ? byId.get(editing.exerciseId) ?? null : null;

  const last = useQuery(
    () =>
      editing
        ? lastSetForExercise(editing.exerciseId, session.id)
        : Promise.resolve(null),
    [editing?.exerciseId, session.id],
    FIXED,
  );

  /* What to aim for on this lift, from the user's own two numbers. The history
     comes out of the read above, so this costs nothing. Working sets only:
     a warm-up is not the set the target is about. */
  const target =
    editing && editingExercise && !editing.isWarmup
      ? nextTarget(
          (byExercise.get(editing.exerciseId) ?? []).filter(
            (s) => s.set.sessionId !== session.id,
          ),
          editingExercise,
        )
      : null;

  if (!sets || !all) return <LoadingScreen title={title} />;

  const slot = program.slots.find((s) => s.order === session.slotOrder) ?? null;
  const working = sets.filter((s) => !s.isWarmup);

  /* Picking the exercise is what creates the row. The numbers come with it, so
     a repeat set is one tap and a heavier one is two. Set two of the day
     copies set one; the first set of the day copies the last session. */
  const pickExercise = async (ex: Exercise) => {
    const inSession = [...sets].reverse().find((s) => s.exerciseId === ex.id);
    const prior = inSession ?? (await lastSetForExercise(ex.id, session.id))?.set ?? null;
    const id = await appendSet(session.id, {
      exerciseId: ex.id,
      reps: ex.measure === "reps" ? prior?.reps ?? 5 : null,
      seconds: ex.measure === "seconds" ? prior?.seconds ?? 30 : null,
      addedKg: prior?.addedKg ?? 0,
      rpe: null,
      isWarmup: false,
      note: "",
    });
    setCelebrate(null);
    setEditingId(id);
    setSheet("set");
  };

  /* PRs are detected the moment the set is closed, which is the moment the
     numbers stop moving. Detected in the gym, shown in the gym. */
  const closeSet = async () => {
    const closed = editingId;
    const closedSet = closed ? sets?.find((s) => s.id === closed) ?? null : null;
    // The rest target comes off the exercise list already in memory, so
    // closing a set costs exactly the reads it always did.
    const restTarget = closedSet
      ? byId.get(closedSet.exerciseId)?.restTargetSeconds ?? 0
      : 0;
    setSheet(null);
    setEditingId(null);
    putRest(restStartingNow(restTarget));
    // Must happen inside this tap: both platforms refuse audio and a wake lock
    // that were not asked for by a real gesture.
    armRest(restTarget);
    if (!closed) return;
    const { prIds: prs } = await prSetIdsForSession(session.id);
    setCelebrate(prs.has(closed) ? closed : null);
  };

  const removeSet = async () => {
    if (!editing) return;
    await deleteSet(editing.id);
    setSheet(null);
    setEditingId(null);
    setCelebrate(null);
  };

  const copyLast = async () => {
    if (!previous) return;
    await copySetsInto(session.id, previous.session.id);
  };

  const remove = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteSession(session.id);
    onDeleted?.();
  };

  // The banner reads the set fresh, so an edit after the record still shows
  // the number that is actually stored.
  const prSet = celebrate ? sets.find((s) => s.id === celebrate) ?? null : null;
  const prExercise = prSet ? byId.get(prSet.exerciseId) ?? null : null;
  const prScore =
    prSet && prExercise ? setScore(prSet, prExercise, session.bodyweightKg) : null;

  // The slot's own category leads the picker. Everything else stays reachable.
  const order = slot?.category
    ? [slot.category, ...CATEGORIES.filter((c) => c !== slot.category)]
    : CATEGORIES;
  const groups = order
    .map((c) => ({
      category: c,
      items: all.filter((e) => !e.archived && e.category === c),
    }))
    .filter((g) => g.items.length > 0);

  // One scale for every bar in the list, so the rows read against each other.
  const heaviest = Math.max(
    1,
    ...sets.map((s) => {
      const ex = byId.get(s.exerciseId);
      return ex ? totalLoad(session.bodyweightKg, ex.bodyweightFactor, s.addedKg) : 0;
    }),
  );

  return (
    <Screen
      title={title}
      status={
        <>
          <span data-log>{session.slotLabelSnap}</span> · C{session.cycleNumber} ·{" "}
          {formatDate(session.date)}
        </>
      }
      aside={<SlotStrip slots={program.slots} activeOrder={session.slotOrder} />}
    >
      {onBack && (
        <Button
          variant="ghost"
          className="-mt-2 self-start"
          icon={<ArrowLeft size={16} weight="bold" />}
          onClick={onBack}
        >
          Back to history
        </Button>
      )}

      {session.status === "skipped" && (
        <p className="rounded-md border-l-2 border-warn bg-surface px-3 py-2 text-small font-medium text-warn">
          Marked skipped. It still holds its position in the loop.
        </p>
      )}

      {/* Bodyweight is half of every load on this screen, so it sits on the
          ground next to the sets rather than boxed away above them. */}
      <div className="flex flex-col gap-4">
        <Stepper
          label="Bodyweight"
          value={session.bodyweightKg}
          step={0.1}
          min={0}
          suffix="kg"
          onChange={(bodyweightKg) => updateSession(session.id, { bodyweightKg })}
        />
        {showDate && (
          <Input
            label="Date"
            id="session-date-edit"
            type="date"
            value={toDateInput(session.date)}
            onChange={(e) =>
              e.target.value &&
              updateSession(session.id, { date: fromDateInput(e.target.value) })
            }
            hint="The cycle number stays put."
          />
        )}
      </div>

      {/* Detected on save, shown at once. PLAN.md section 5. */}
      {prSet && prExercise && prScore !== null && (
        /* The one loud thing in the app. Gold, and it stamps in rather than
           fading, because a record is struck, not eased into. */
        <div
          data-pr-banner
          className="stamp-in flex items-start gap-3 rounded-lg border border-record/50 bg-record/10 px-4 py-3"
        >
          <Trophy size={22} weight="fill" className="mt-0.5 shrink-0 text-record" />
          <div className="flex-1">
            <p className="text-body font-semibold text-record">
              Personal record — {prExercise.name}
            </p>
            <p className="num mt-0.5 text-small text-ink-muted">
              {formatEffort(prSet)} · {formatAdded(prSet.addedKg)} ·{" "}
              {scoreLabel(prExercise.measure)}{" "}
              {formatScore(prScore, prExercise.measure)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCelebrate(null)}
            className="no-select text-small font-medium text-ink-muted"
          >
            Hide
          </button>
        </div>
      )}

      {rest !== null && (
        <RestTimer
          rest={rest}
          onFire={() => {
            fireRest();
            // The rest is over, so the screen is allowed to sleep again.
            // Holding it past the bell only costs battery.
            releaseRest();
            putRest({ ...rest, fired: true });
          }}
          /* A nudge and a reset are both taps, so both may take the wake lock
             back — the rest is running again and the bell has to land. */
          onNudge={(delta) => {
            const next = restNudged(rest, delta);
            if (!next.fired) armRest(next.target);
            putRest(next);
          }}
          onReset={() => {
            const next = restRestarted(rest);
            armRest(next.target);
            putRest(next);
          }}
          onDismiss={() => {
            putRest(null);
            releaseRest();
          }}
        />
      )}

      <section className="flex flex-col gap-2">
        <h2 className="label">
          Sets · <span className="num">{working.length}</span> working
        </h2>

        {sets.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-body text-ink-muted">
            No sets yet. Add the first one.
          </p>
        ) : (
          /* No card around this list. The rows are the content, the hairlines
             are enough to separate them, and the bar under each one is what
             makes the column readable at a glance. */
          <ul data-list="sets" className="flex flex-col">
            {sets.map((s, i) => {
              const ex = byId.get(s.exerciseId);
              const body = ex ? Math.round(session.bodyweightKg * ex.bodyweightFactor * 10) / 10 : 0;
              const load = ex
                ? totalLoad(session.bodyweightKg, ex.bodyweightFactor, s.addedKg)
                : null;
              return (
                <li
                  key={s.id}
                  data-set={s.order}
                  className="border-b border-line first:border-t first:border-line"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(s.id);
                      setSheet("set");
                    }}
                    className="flex min-h-[var(--tap-lg)] w-full flex-col gap-1.5 py-3 text-left active:bg-sunken"
                  >
                    <span className="flex w-full items-baseline justify-between gap-3">
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex items-center gap-2">
                          <span className="num text-small text-ink-muted">{i + 1}</span>
                          <span
                            className={`truncate text-body font-medium ${
                              s.isWarmup ? "text-ink-muted" : "text-ink"
                            }`}
                          >
                            {ex?.name ?? "Removed exercise"}
                          </span>
                          {s.isWarmup && (
                            <span className="shrink-0 rounded-sm bg-sunken px-1.5 py-0.5 text-micro font-semibold uppercase text-ink-muted">
                              Warm-up
                            </span>
                          )}
                          {prIds?.has(s.id) && (
                            <span
                              data-pr
                              className="flex shrink-0 items-center gap-1 rounded-sm bg-record px-1.5 py-0.5 text-micro font-semibold uppercase text-paper"
                            >
                              <Trophy size={11} weight="fill" />
                              PR
                            </span>
                          )}
                        </span>
                        <span className="num text-small text-ink-muted">
                          {formatEffort(s)} · {formatAdded(s.addedKg)}
                          {s.rpe !== null ? ` · RPE ${s.rpe}` : ""}
                        </span>
                      </span>

                      {/* The load is what the row is for, so it is the number
                          the eye lands on first. */}
                      <span
                        className={`stamp shrink-0 text-right text-h1 font-semibold leading-none ${
                          prIds?.has(s.id) ? "flare text-record" : "text-ink"
                        }`}
                      >
                        {load ?? "—"}
                        <span className="ml-1 font-sans text-small font-normal text-ink-muted">
                          kg
                        </span>
                      </span>
                    </span>

                    {ex && (
                      <LoadBar
                        body={body}
                        added={s.addedKg}
                        max={heaviest}
                        muted={s.isWarmup}
                      />
                    )}

                    {s.note && (
                      <span className="text-small text-ink-muted">{s.note}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Button
        full
        size="lg"
        icon={<Plus size={18} weight="bold" />}
        onClick={() => setSheet("picker")}
      >
        Add set
      </Button>

      {sets.length === 0 && previous && (
        <Button
          full
          variant="secondary"
          icon={<Copy size={16} weight="bold" />}
          onClick={copyLast}
        >
          Copy last {previous.session.slotLabelSnap} ({previous.setCount} sets)
        </Button>
      )}

      <Card title="Session note">
        <textarea
          id="session-note"
          rows={3}
          value={note.value}
          placeholder="How it felt. Anything to remember."
          onChange={(e) => note.onChange(e.target.value)}
          onBlur={note.onBlur}
          className="w-full resize-none rounded-sm border border-line-strong bg-surface px-3 py-2 text-body text-ink placeholder:text-ink-faint focus:border-accent"
        />
      </Card>

      <div className="flex flex-col gap-2">
        {/* The one way out of the log. Every set is already saved, so this
            closes the screen rather than committing anything. */}
        {onDone && (
          <Button
            full
            size="lg"
            icon={<Check size={18} weight="bold" />}
            onClick={onDone}
          >
            Done
          </Button>
        )}
        <Button
          full
          variant="ghost"
          icon={<SkipForward size={16} weight="bold" />}
          onClick={() =>
            updateSession(session.id, {
              status: session.status === "skipped" ? "done" : "skipped",
            })
          }
        >
          {session.status === "skipped" ? "Mark done" : "Mark skipped"}
        </Button>
        {nextLabel && onStartNext && (
          <Button full variant="secondary" onClick={onStartNext}>
            Start next: {nextLabel}
          </Button>
        )}
        <Button
          full
          variant="danger"
          icon={<Trash size={16} weight="bold" />}
          onClick={remove}
        >
          {confirmDelete ? "Tap again to delete" : "Delete session"}
        </Button>
      </div>

      <Sheet open={sheet === "picker"} onClose={() => setSheet(null)} title="Add set">
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={g.category} className="flex flex-col gap-2">
              <h3 className="label">
                {CATEGORY_LABEL[g.category]}
              </h3>
              <ul className="overflow-hidden rounded-md border border-line">
                {g.items.map((e) => (
                  <li key={e.id} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      data-pick-exercise={e.id}
                      onClick={() => pickExercise(e)}
                      className="flex min-h-[var(--tap-lg)] w-full items-center justify-between gap-3 px-4 text-left active:bg-sunken"
                    >
                      <span className="text-body font-medium text-ink">{e.name}</span>
                      <span className="num text-small text-ink-muted">
                        {e.measure === "reps" ? "reps" : "sec"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Sheet>

      <Sheet
        open={sheet === "set" && Boolean(editing)}
        onClose={closeSet}
        title={editingExercise?.name ?? "Set"}
      >
        {editing && editingExercise && (
          <div className="flex flex-col gap-5">
            {/* What to aim for, what was done last time, and the rule that
                connects them — one block, so the target is never a number
                that arrived from nowhere. */}
            <div className="flex flex-col gap-1">
              {target && (
                <p data-target className="text-body font-semibold text-ink">
                  Target{" "}
                  <span className="num">{formatTarget(target, editingExercise)}</span>
                </p>
              )}

              <p className="num text-small text-ink-muted">
                {last
                  ? `Last time: ${formatEffort(last.set)} · ${formatAdded(last.set.addedKg)}`
                  : "First time logging this one."}
              </p>

              {target && editingExercise.targetHigh !== null && (
                <p className="text-small text-ink-muted">
                  Two sessions at {editingExercise.targetHigh}, then{" "}
                  {formatAdded(editingExercise.incrementKg)}.
                </p>
              )}
            </div>

            {editingExercise.measure === "reps" ? (
              <Stepper
                label="Reps"
                value={editing.reps ?? 0}
                step={1}
                min={0}
                ghost={last?.set.reps != null ? String(last.set.reps) : undefined}
                onChange={(reps) => updateSet(editing.id, { reps, seconds: null })}
              />
            ) : (
              <Stepper
                label="Seconds"
                value={editing.seconds ?? 0}
                step={5}
                min={0}
                suffix="s"
                ghost={last?.set.seconds != null ? String(last.set.seconds) : undefined}
                onChange={(seconds) => updateSet(editing.id, { seconds, reps: null })}
              />
            )}

            <div className="flex flex-col gap-2">
              <Stepper
                label="Added weight"
                value={editing.addedKg}
                step={2.5}
                suffix="kg"
                ghost={last ? String(last.set.addedKg) : undefined}
                onChange={(addedKg) => updateSet(editing.id, { addedKg })}
              />
              <p className="text-small text-ink-muted">
                Negative is band assistance. Type a minus sign, or step below zero.
              </p>
            </div>

            <p data-total className="text-body text-ink-muted">
              Total load{" "}
              <span className="num text-h1 text-ink">
                {totalLoad(
                  session.bodyweightKg,
                  editingExercise.bodyweightFactor,
                  editing.addedKg,
                )}
              </span>{" "}
              kg
            </p>

            <div className="flex flex-col gap-2">
              <Stepper
                label="RPE"
                value={editing.rpe ?? 0}
                step={0.5}
                min={0}
                max={10}
                onChange={(rpe) => updateSet(editing.id, { rpe: rpe === 0 ? null : rpe })}
              />
              <p className="text-small text-ink-muted">Optional. Zero leaves it blank.</p>
            </div>

            <Segmented<"work" | "warmup">
              label="Type"
              value={editing.isWarmup ? "warmup" : "work"}
              options={[
                { value: "work", label: "Working set" },
                { value: "warmup", label: "Warm-up" },
              ]}
              onChange={(v) => updateSet(editing.id, { isWarmup: v === "warmup" })}
            />

            <SetNote key={editing.id} setId={editing.id} initial={editing.note} />

            <p className="text-small text-ink-muted">
              Saved as you type. There is no save button.
            </p>

            <Button full size="lg" onClick={closeSet}>
              Done
            </Button>
            <Button full variant="danger" onClick={removeSet}>
              Delete set
            </Button>
          </div>
        )}
      </Sheet>
    </Screen>
  );
}
