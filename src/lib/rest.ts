"use client";

/* =========================================================================
   The rest alert. Three channels, each independently guarded, because no
   single one of them works everywhere:

     beep   -- works on both platforms while the page is foreground
     buzz   -- Android only; iOS has never shipped the Vibration API
     banner -- needs a permission granted from a real tap, iOS 16.4+

   And one thing that is not a channel but is what actually makes the others
   land: a screen wake lock. If the screen never sleeps, the page stays
   foreground, timers are not throttled, and the beep is on time. With the
   screen locked on iOS the whole app is suspended and nothing here can run.
   That limit is real and the Settings copy says so.

   Nothing in this file may throw. A missing API is a silent no-op, because a
   rest timer is not worth an error screen mid-session.
   ========================================================================= */

let ctx: AudioContext | null = null;
let lock: WakeLockSentinel | null = null;
/**
 * Whether a rest is actually running. Without it the re-acquire below fires on
 * the very first tab switch of a visit — `lock` is null before anything has
 * ever been armed — and the app would hold the screen awake for a rest that
 * does not exist, and go on doing it after every dismiss.
 */
let wanted = false;

/** Whether the beep plays. Kept on the device rather than in the account: it
    is a property of where you are training, not of who you are. */
const SOUND_KEY = "arian.rest.sound";

/** Lazily made, and resumed from inside a tap. Both platforms refuse audio
    that was not asked for by a gesture, and closing a set is that gesture. */
function audio() {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx ??= new Ctor();
  } catch {
    return null;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Take the wake lock. Browsers drop it whenever the page hides, so this is
    also called again on every return to visibility. */
async function hold() {
  try {
    if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    lock = await navigator.wakeLock.request("screen");
  } catch {
    // Denied, or the tab lost focus mid-request. Not worth telling anyone.
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (wanted && document.visibilityState === "visible" && lock === null) void hold();
  });
}

/** The beep is the one channel a gym might not want. On unless turned off. */
export function restSoundOn() {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setRestSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // Private mode, or storage full. The setting simply does not stick.
  }
}

/** Called from the tap that closes a set. Unlocks audio while a gesture is
    still on the stack, and keeps the screen up for the rest that follows. */
export function armRest(seconds: number) {
  if (seconds <= 0) return;
  wanted = true;
  audio();
  void hold();
}

/** Rest is over. Every channel is optional and none of them blocks another. */
export function fireRest() {
  const c = restSoundOn() ? audio() : null;
  if (c) {
    // Two short tones. Long enough to hear over a gym, short enough not to
    // become the thing everyone looks at.
    for (const [at, hz] of [
      [0, 880],
      [0.18, 1180],
    ] as const) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, c.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.3, c.currentTime + at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + 0.15);
      osc.connect(gain).connect(c.destination);
      osc.start(c.currentTime + at);
      osc.stop(c.currentTime + at + 0.16);
    }
  }

  // Android only. On iOS this property has never existed.
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate([200, 100, 200]);
  }

  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    void navigator.serviceWorker?.ready
      .then((reg) =>
        reg.showNotification("Rest is up", { tag: "arian-rest", body: "Next set." }),
      )
      .catch(() => {});
  }
}

/**
 * The rest is over, by the bell or by hand. Let the screen sleep again.
 * Safe to call twice, and safe to call when nothing was ever held.
 */
export function releaseRest() {
  wanted = false;
  void lock?.release().catch(() => {});
  lock = null;
}

/** MUST be called from inside a real click handler. A request made from an
    effect or a timeout is silently refused on iOS. */
export async function askToNotify(): Promise<NotificationPermission> {
  if (typeof Notification === "undefined") return "denied";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}
