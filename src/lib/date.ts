/** `<input type="date">` speaks local YYYY-MM-DD. Date.toISOString() does not. */
export function toDateInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parsed as local midnight. `new Date("2026-09-01")` would be UTC midnight. */
export function fromDateInput(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function formatDate(d: Date) {
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Sessions are stored at local midnight, so "same day" is a plain compare. */
export function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** The other end of that day. A timestamptz query needs both bounds. */
export function endOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export function sameDay(a: Date, b: Date) {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

/** A count of seconds as a clock. Never negative: below zero reads 0:00. */
export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Seconds remaining, as a clock. Past zero it keeps going and wears a plus,
 * because "how long have I actually been sitting here" is the question a rest
 * timer exists to answer, and a timer frozen at 0:00 has thrown it away.
 */
export function formatCountdown(secondsLeft: number) {
  const over = secondsLeft < 0;
  const s = Math.floor(Math.abs(secondsLeft));
  const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return over ? `+${clock}` : clock;
}
