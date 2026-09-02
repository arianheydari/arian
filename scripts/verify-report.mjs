// Sprint 5 verification. The gate in PLAN.md is "run the report on real logged
// data, check every number by hand", so this logs a program whose every number
// is worked out on paper first, then reads the screen back and compares.
//
// The data, and the arithmetic it must produce:
//
//   Loop: Day1 Pull (work) / Day2 Rest / Day3 Push (work) / Day4 Legs (work) /
//         Day5 Rest.  5 slots planned per lap, 3 of them work.
//
//   S1  1 Jun  slot1  80 kg  Pull-up   5 x +10  RPE 8
//   S2  3 Jun  slot3  80 kg  Dip       5 x  +0
//   S3  4 Jun  slot4  80 kg  Push-up  10 x  +0
//   S4  8 Jun  slot1  80 kg  Pull-up   5 x +20  RPE 7
//   S5 10 Jun  slot3  80 kg  Dip       5 x  +5
//   S6 11 Jun  slot4  80 kg  Push-up  10 x  +0
//   S7 13 Jun  slot1  80 kg  Pull-up   5 x +30  RPE 7
//
//   total load = bodyweight x factor + plate. Push-up factor is 0.65.
//     Pull-up   90 / 100 / 110 kg      Dip 80 / 85 kg      Push-up 52 kg
//   e1RM = load x (1 + reps/30)
//     Pull-up   105 / 116.7 / 128.3    Dip 93.3 / 99.2     Push-up 69.3
//   volume = load x reps
//     450 / 400 / 520 / 500 / 425 / 520 / 550  =  3365 kg
//     of which my body is 3040 kg and the plate is 325 kg -> 90% is me
//   cycles: 3 started, 2 completed. 7 sessions done of 9 planned.
//   cadence: cycle 1 = 1 Jun -> 8 Jun = 7 days. cycle 2 = 8 -> 13 = 5 days.
//   consistency: 12 days / 2 cycles = 6 days a lap against a planned 5.
//   records: pull-up 3, dip 2, push-up 1 = 6.
//
// Run with the production server up: node scripts/verify-report.mjs
// SUPABASE.md section 14. This script resets and reads the app's data through
// IndexedDB, which the app no longer uses: storage is Supabase, behind a login.
// Rewriting it needs a decision this file cannot make on its own -- which account
// it is allowed to wipe, and where its password comes from. Until that is made
// it stops here rather than reporting a pass it did not earn.
console.error("BLOCKED verify:report -- drives IndexedDB, which this app no longer uses.");
console.error("        Rewrite it against Supabase first. See SUPABASE.md section 14.");
process.exit(1);

import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://localhost:3000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

let bad = 0;
const fail = (msg) => {
  console.error("FAIL " + msg);
  bad++;
};
const pass = (msg) => console.log("pass " + msg);
const eq = (got, want, what) =>
  got === want ? pass(`${what}: ${got}`) : fail(`${what}: got ${got}, want ${want}`);
const has = (got, want, what) => {
  const flat = String(got).replace(/\s+/g, " ").trim();
  if (flat.includes(want)) pass(`${what}: "${want}"`);
  else fail(`${what}: "${flat.slice(0, 160)}" has no "${want}"`);
};
const hasNot = (got, want, what) => {
  const flat = String(got).replace(/\s+/g, " ").trim();
  if (!flat.includes(want)) pass(what);
  else fail(`${what}: found "${want}" and should not have`);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  // Dates are read back off the screen, so the locale must not float.
  args: ["--no-sandbox", "--lang=en-US"],
});

const page = await browser.newPage();
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2 });

const clickText = async (sel, text) => {
  const hit = await page.$$eval(
    sel,
    (els, t) => {
      const el = els.find((e) => e.innerText.trim() === t || e.innerText.includes(t));
      if (el) el.click();
      return Boolean(el);
    },
    text,
  );
  if (!hit) throw new Error(`no ${sel} containing "${text}"`);
};

const setInput = (sel, value) =>
  page.$eval(
    sel,
    (el, v) => {
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    value,
  );

/* Steppers take their id from React, so they are found by their label text. */
const setStepper = async (label, value) => {
  const found = await page.evaluate(
    (l, v) => {
      const lab = [...document.querySelectorAll("label")].find(
        (e) => e.textContent.trim() === l,
      );
      const el = lab && lab.parentElement.querySelector("input");
      if (!el) return false;
      el.focus();
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    },
    label,
    value,
  );
  if (!found) throw new Error(`no stepper labelled "${label}"`);
  await page.evaluate((l) => {
    const lab = [...document.querySelectorAll("label")].find(
      (e) => e.textContent.trim() === l,
    );
    lab?.parentElement.querySelector("input")?.blur();
  }, label);
};

const text = (sel) => page.$eval(sel, (el) => el.innerText.trim());
const body = () => page.evaluate(() => document.body.innerText);
const sheetGone = () => page.waitForSelector('[role="dialog"]', { hidden: true });
const waitSheet = (title) =>
  page.waitForFunction(
    (t) => document.querySelector('[role="dialog"]')?.getAttribute("aria-label") === t,
    {},
    title,
  );

const addSet = async (exercise, { reps, addedKg, rpe }) => {
  await clickText("button", "Add set");
  await waitSheet("Add set");
  await clickText('[role="dialog"] button', exercise);
  await waitSheet(exercise);
  await setStepper("Reps", String(reps));
  await setStepper("Added weight", String(addedKg));
  if (rpe !== undefined) await setStepper("RPE", String(rpe));
  await clickText('[role="dialog"] button', "Done");
  await sheetGone();
};

/** One whole session, dated and slotted by hand through the History sheet. */
const logSession = async (slot, date, kg, sets) => {
  await page.goto(BASE + "/history", { waitUntil: "networkidle0" });
  await clickText("button", "Add a session I forgot");
  await waitSheet("Add past session");
  await page.click(`[data-pick="${slot}"]`);
  await setInput("#session-date", date);
  await setStepper("Bodyweight", String(kg));
  await clickText('[role="dialog"] button', "Log session");
  await page.waitForSelector("[data-log]");
  for (const s of sets) await addSet(s.exercise, s);
};

/** Opens a chart's collapsed table and returns it as rows of cell text. */
const chartTable = (title) =>
  page.evaluate((t) => {
    const card = [...document.querySelectorAll("[data-chart]")].find(
      (e) => e.getAttribute("data-chart") === t,
    );
    if (!card) return null;
    const details = card.querySelector("details");
    if (details) details.open = true;
    return [...card.querySelectorAll("tbody tr")].map((tr) =>
      [...tr.children].map((td) => td.innerText.trim()),
    );
  }, title);

const chartText = (title) =>
  page.evaluate((t) => {
    const card = [...document.querySelectorAll("[data-chart]")].find(
      (e) => e.getAttribute("data-chart") === t,
    );
    return card ? card.innerText.replace(/\s+/g, " ") : "";
  }, title);

try {
  /* ------------------------------------------------- 0. a clean database */
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.deleteDatabase("arian");
        req.onsuccess = resolve;
        req.onerror = resolve;
        req.onblocked = resolve;
      }),
  );

  /* -------------------------------- 1. the report with nothing behind it */
  await page.goto(BASE + "/report", { waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.body.innerText.includes("No program yet"));
  pass("with no program at all, the report says so instead of breaking");

  /* ------------------------------------------------------ 2. the program */
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await clickText("button", "New program");
  await page.waitForSelector("#program-name");
  await page.type("#program-name", "Winter Block 1");
  await clickText('[role="dialog"] button', "Start program");
  await sheetGone();
  pass("program created on the default 5-slot loop");

  /* --------------------------------------------------- 3. seven sessions */
  await logSession(1, "2026-06-01", 80, [
    { exercise: "Weighted Pull-up", reps: 5, addedKg: 10, rpe: 8 },
  ]);
  await logSession(3, "2026-06-03", 80, [
    { exercise: "Weighted Dip", reps: 5, addedKg: 0 },
  ]);
  await logSession(4, "2026-06-04", 80, [{ exercise: "Push-up", reps: 10, addedKg: 0 }]);
  await logSession(1, "2026-06-08", 80, [
    { exercise: "Weighted Pull-up", reps: 5, addedKg: 20, rpe: 7 },
  ]);
  await logSession(3, "2026-06-10", 80, [
    { exercise: "Weighted Dip", reps: 5, addedKg: 5 },
  ]);
  await logSession(4, "2026-06-11", 80, [{ exercise: "Push-up", reps: 10, addedKg: 0 }]);
  await logSession(1, "2026-06-13", 80, [
    { exercise: "Weighted Pull-up", reps: 5, addedKg: 30, rpe: 7 },
  ]);
  pass("7 sessions logged across 3 cycles, on hand-picked dates");

  /* -------------------------------------------------------- 4. the header */
  await page.goto(BASE + "/report", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-report]");
  const header = await body();
  has(header, "Winter Block 1", "the active program is picked by default");
  has(header, "running", "an unfinished program says running, not a fake end date");
  has(
    await text("[data-logged-range]"),
    "Jun 1, 2026 — Jun 13, 2026",
    "the logged range is the real work, not the day the program was created",
  );

  const counts = await page.$$eval("dl dd", (els) => els.map((e) => e.innerText.trim()));
  eq(counts[0], "2", "cycles completed: 3 started, so 2 are behind me");
  eq(counts[1].replace(/\s/g, ""), "7/9", "sessions done against 3 work slots x 3 cycles");
  eq(counts[2], "0", "nothing skipped");

  /* -------------------------------------------- 5. the headline numbers */
  has(await text("[data-hero]"), "3,365", "total working volume: 450+400+520+500+425+520+550");
  const stats = await body();
  has(stats, "Days per cycle", "consistency is on the screen");
  has(stats, "planned 5", "against the planned lap length");
  const pace = await text('[data-stat="Days per cycle"]');
  has(pace, "6", "12 days over 2 completed cycles is 6 days a lap");
  has(await text('[data-stat="Bodyweight"]'), "80 kg", "bodyweight at the end");
  has(await text('[data-stat="Bodyweight"]'), "no change", "and it did not move");

  /* ------------------------------------------------ 6. strength per lift */
  const strength = await text("[data-strength]");
  has(strength, "105 kg → 128.3 kg", "pull-up e1RM, on total load not on the plate");
  has(strength, "+23.3 kg", "pull-up gain in kg");
  has(strength, "+22.2%", "23.3 / 105 = 22.2%");
  has(strength, "93.3 kg → 99.2 kg", "dip e1RM");
  has(strength, "+5.9 kg", "dip gain");
  has(strength, "+6.3%", "5.9 / 93.3 = 6.3%");
  has(strength, "no change", "push-up did not move: 52 kg x (1 + 10/30) both times");

  /* ------------------------------------------------ 7.1 the cycle ribbon */
  const ribbon = await chartTable("Cycle ribbon");
  eq(ribbon.length, 3, "the ribbon has one cluster per started cycle");
  eq(ribbon[0].join("|"), "C1|3|0|3", "cycle 1: 3 trained, 0 skipped, 3 records");
  eq(ribbon[2].join("|"), "C3|1|0|1", "cycle 3 is half done and says so");

  /* ---------------------------------------------- 7.2 the strength ladder */
  await page.click('[data-ladder-picker] button:nth-child(3)');
  await page.waitForFunction(() =>
    document.body.innerText.includes("105 kg to 128.3 kg"),
  );
  has(
    await chartText("Strength ladder"),
    "105 kg to 128.3 kg (+22.2%)",
    "the ladder reads the same climb as the table",
  );
  const ladder = await chartTable("Strength ladder");
  eq(ladder.length, 3, "one point per session the pull-up appeared in");
  eq(ladder[0][2], "105", "session 1 e1RM");
  eq(ladder[0][3], "93.3", "and its bodyweight-only baseline: 80 x (1 + 5/30)");
  eq(ladder[2][2], "128.3", "session 7 e1RM");
  eq(ladder.filter((r) => r[4] === "yes").length, 3, "every pull-up session was a record");

  /* -------------------------------------------------- 7.3 the load stack */
  has(
    await chartText("Load stack"),
    "90% of the work in this program was my own bodyweight",
    "the core promise, in one sentence: 3040 of 3365 kg is me",
  );
  const stack = await chartTable("Load stack");
  eq(stack.length, 7, "one point per session");
  eq(stack[0].slice(2).join("|"), "400|50|450", "session 1: 80x5 body, 10x5 plate");
  eq(stack[6].slice(2).join("|"), "400|150|550", "session 7: the plate grew, the body did not");

  /* ------------------------------------------------ 7.4 the effort drift */
  const drift = await chartTable("Effort drift");
  eq(drift.length, 3, "one dot per working set that carried an RPE");
  eq(drift[0].slice(1).join("|"), "90|8", "90 kg felt like an 8");
  eq(drift[2].slice(1).join("|"), "110|7", "110 kg felt like a 7: heavier, easier");

  /* ------------------------------------------------- 7.5 the volume grid */
  eq(
    await page.$$eval("[data-volume-grid] li", (els) => els.length),
    3,
    "one sparkline per lift trained",
  );
  const grid = await chartTable("Volume grid");
  const pullRow = grid.find((r) => r[0] === "Weighted Pull-up");
  eq(pullRow.slice(1).join("|"), "1,500|450|550", "pull-up work: 450 + 500 + 550");

  /* ----------------------------------------------- 7.6 the cadence strip */
  const cadence = await chartTable("Cadence strip");
  eq(cadence.length, 2, "only laps with a successor can be measured");
  eq(cadence[0].join("|"), "C1|7|+2", "1 Jun to 8 Jun is 7 days, 2 over the plan");
  eq(cadence[1].join("|"), "C2|5|0", "8 Jun to 13 Jun is 5 days, exactly on plan");
  has(
    await chartText("Cadence strip"),
    "6 days a lap on average, against a planned 5. I am slipping.",
    "the discipline score says the uncomfortable thing",
  );

  /* --------------------------------------------------- 8. the narrative */
  const story = await text("[data-narrative]");
  has(story, "Biggest gain: Weighted Pull-up, up 22.2%", "biggest gain");
  has(story, "Biggest stall: Push-up, only up 0%", "biggest stall");
  has(story, "Best single session: session 7", "best single session");
  has(story, "550 kg over 1 working set.", "with its volume, and no plural on one set");

  const prs = await page.$$eval("[data-prs] li", (els) => els.length);
  eq(prs, 6, "records: 3 pull-up, 2 dip, 1 push-up");
  has(await text("[data-prs]"), "128.3 kg", "the standing pull-up record is listed");

  await page.screenshot({ path: "scripts/report.png", fullPage: true });
  pass("screenshot written to scripts/report.png");

  /* ------------------------- 9. thin data: a brand new program must not crash */
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await clickText("button", "Finish program");
  await waitSheet("Finish program");
  await clickText('[role="dialog"] button', "Finish");
  await sheetGone();
  await clickText("button", "New program");
  await page.waitForSelector("#program-name");
  await page.type("#program-name", "Thin Block");
  await clickText('[role="dialog"] button', "Start program");
  await sheetGone();

  await logSession(1, "2026-07-01", 80, [
    { exercise: "Weighted Pull-up", reps: 3, addedKg: 5 },
  ]);

  await page.goto(BASE + "/report", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-report]");
  const thin = await body();
  has(thin, "Thin Block", "the new active program is the default again");
  has(thin, "One session so far", "the ladder refuses to draw a climb through one point");
  has(thin, "No lap of the loop is finished yet", "cadence has nothing to measure yet");
  has(thin, "No working set carries an RPE yet", "the scatter says what it is missing");
  hasNot(thin, "NaN", "no chart divided by a zero span");
  hasNot(thin, "Infinity", "no scale blew up on a single point");
  pass("a one-session program renders every chart without crashing");

  /* ------------------------------ 10. the picker goes back to the old block */
  await clickText("button", "Another program");
  await waitSheet("Pick a program");
  await clickText('[role="dialog"] button', "Winter Block 1");
  await sheetGone();
  await page.waitForFunction(() => document.body.innerText.includes("3,365"));
  has(await body(), "FINISHED PROGRAM", "a finished program still reports");
  has(await text("[data-hero]"), "3,365", "and its numbers are unchanged");
} catch (err) {
  fail(err.message);
} finally {
  await browser.close();
}

if (bad) process.exitCode = 1;
console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
