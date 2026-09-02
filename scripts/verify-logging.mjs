// Sprint 3 verification. Drives a whole workout on the Today screen, in real
// Chrome, with the network switched off. That is the gym case: phone in
// aeroplane mode, one hand, nothing lost.
// Run with the production server up: node scripts/verify-logging.mjs
// SUPABASE.md section 14. This script resets and reads the app's data through
// IndexedDB, which the app no longer uses: storage is Supabase, behind a login.
// Rewriting it needs a decision this file cannot make on its own -- which account
// it is allowed to wipe, and where its password comes from. Until that is made
// it stops here rather than reporting a pass it did not earn.
console.error("BLOCKED verify:logging -- drives IndexedDB, which this app no longer uses.");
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
  const flat = String(got).replace(/\n/g, " ");
  if (flat.includes(want)) pass(`${what}: ${flat.slice(0, 90)}`);
  else fail(`${what}: "${flat.slice(0, 90)}" has no "${want}"`);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox"],
});

const page = await browser.newPage();
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2 });

// The fixed tab bar covers the bottom of the page, so a real mouse click can
// land on it. Everything is clicked from inside the document instead.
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

/* Steppers take their id from React, so they are found by their label text.
   React only reads a native input event, and the stepper commits on blur, so
   the two are done as separate steps. */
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
  // A separate step, so React has flushed the typed value before it commits.
  await page.evaluate((l) => {
    const lab = [...document.querySelectorAll("label")].find(
      (e) => e.textContent.trim() === l,
    );
    lab?.parentElement.querySelector("input")?.blur();
  }, label);
};

const readStepper = (label, attr) =>
  page.evaluate(
    (l, a) => {
      const lab = [...document.querySelectorAll("label")].find(
        (e) => e.textContent.trim() === l,
      );
      const el = lab && lab.parentElement.querySelector("input");
      if (!el) return null;
      return a ? el.getAttribute(a) : el.value;
    },
    label,
    attr ?? null,
  );

/** Notes save on every keystroke, so no blur is needed here. */
const typeInto = (sel, value) =>
  page.$eval(
    sel,
    (el, v) => {
      const proto =
        el.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      el.focus();
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    value,
  );

const text = (sel) => page.$eval(sel, (el) => el.innerText.trim());
const body = () => page.evaluate(() => document.body.innerText);
const sheetGone = () => page.waitForSelector('[role="dialog"]', { hidden: true });
const waitSheet = (title) =>
  page.waitForFunction(
    (t) => document.querySelector('[role="dialog"]')?.getAttribute("aria-label") === t,
    {},
    title,
  );
const waitText = (sel, needle) =>
  page.waitForFunction(
    (s, n) => document.querySelector(s)?.innerText.includes(n),
    {},
    sel,
    needle,
  );

const store = (name) =>
  page.evaluate(
    (n) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("arian");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const all = req.result.transaction(n, "readonly").objectStore(n).getAll();
          // Serialised in the page: a Date does not survive the bridge intact.
          all.onsuccess = () => resolve(JSON.parse(JSON.stringify(all.result)));
          all.onerror = () => reject(all.error);
        };
      }),
    name,
  );

/** Autosave is asynchronous, so a database check waits a moment for it. */
const until = async (check, what) => {
  for (let i = 0; i < 25; i++) {
    if (await check()) return pass(what);
    await new Promise((r) => setTimeout(r, 100));
  }
  fail("never happened: " + what);
};

/** Adds a set through the real two-step sheet: pick the lift, then the numbers. */
const addSet = async (exercise) => {
  await clickText("button", "Add set");
  await waitSheet("Add set");
  await clickText('[role="dialog"] button', exercise);
  await waitSheet(exercise);
};

try {
  /* ------------------------------------------------ 1. a program to log into */
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await clickText("button", "New program");
  await page.waitForSelector("#program-name");
  await page.type("#program-name", "Log Test");
  await clickText('[role="dialog"] button', "Start program");
  await sheetGone();
  pass("program created");

  /* ------------------------------------------ 2. cut the network. Gym mode. */
  const cdp = await page.createCDPSession();
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  pass("network switched off: every check below is offline");

  /* ---------------------------------------------------- 3. one tap to start */
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-next]");
  eq(await text("[data-next]"), "Day 1 — Pull", "next up");

  await clickText("button", "Start session");
  await page.waitForSelector("[data-log]");
  eq(await text("[data-log]"), "Day 1 — Pull", "one tap opens the log");

  const started = await store("sessions");
  eq(started.length, 1, "session written on the first tap");
  eq(started[0].bodyweightKg, 75, "bodyweight prefilled");

  /* ------------------------------------------------------- 4. bodyweight */
  await setStepper("Bodyweight", "82");
  await until(
    async () => (await store("sessions"))[0]?.bodyweightKg === 82,
    "bodyweight edited on the log screen and saved",
  );

  /* --------------------------------------------- 5. first set, the real one */
  await addSet("Weighted Pull-up");
  eq(await readStepper("Reps"), "5", "new set starts at 5 reps");
  eq(await readStepper("Added weight"), "0", "new set starts at bodyweight only");

  await setStepper("Reps", "6");
  await setStepper("Added weight", "20");
  await setStepper("RPE", "8");
  await typeInto("#set-note", "felt strong");
  await waitText("[data-total]", "102");
  pass("total load is body plus plate: 82 + 20 = 102");
  await clickText('[role="dialog"] button', "Done");
  await sheetGone();

  const one = (await store("sets"))[0];
  eq(one.reps, 6, "reps stored");
  eq(one.addedKg, 20, "added weight stored");
  eq(one.rpe, 8, "rpe stored");
  eq(one.note, "felt strong", "set note stored");
  eq(one.seconds, null, "a rep set stores no seconds");

  await page.waitForSelector("[data-rest]");
  has(await text("[data-rest]"), ":", "rest timer runs between sets");

  /* --------------------------------- 6. band assistance is negative weight */
  await addSet("Weighted Dip");
  await setStepper("Reps", "8");
  await setStepper("Added weight", "-15");
  await waitText("[data-total]", "67");
  pass("negative added weight lowers total load: 82 - 15 = 67");
  await clickText('[role="dialog"] button', "Done");
  await sheetGone();

  const dip = (await store("sets")).find((s) => s.addedKg < 0);
  if (dip && dip.addedKg === -15) pass("band assistance stored as -15 kg");
  else fail("negative added weight not stored: " + JSON.stringify(dip));

  /* --------------------------------- 7. second set of the same lift, warm-up */
  await addSet("Weighted Pull-up");
  eq(await readStepper("Reps"), "6", "repeat set prefills from the set before it");
  eq(await readStepper("Added weight"), "20", "repeat set prefills the weight too");
  await clickText('[role="dialog"] button', "Warm-up");
  await clickText('[role="dialog"] button', "Done");
  await sheetGone();

  const three = await store("sets");
  eq(three.length, 3, "three sets logged");
  eq(three.filter((s) => s.isWarmup).length, 1, "one of them is a warm-up");
  has(
    (await body()).toLowerCase(),
    "2 working",
    "warm-ups are left out of the working count",
  );

  /* --------------------------------------------------- 8. the session note */
  await typeInto("#session-note", "hot gym, no chalk");
  await until(
    async () => (await store("sessions")).some((s) => s.note === "hot gym, no chalk"),
    "session note saved as it is typed",
  );

  /* ------------------------------- 9. close the app mid-workout, come back */
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-log]");
  eq(await text("[data-log]"), "Day 1 — Pull", "the session reopens after a reload");
  const rows = await page.$$eval('ul[data-list="sets"] li', (els) => els.length);
  eq(rows, 3, "every set survived the reload");
  eq(await readStepper("Bodyweight"), "82", "bodyweight survived the reload");
  eq(
    await page.$eval("#session-note", (el) => el.value),
    "hot gym, no chalk",
    "session note survived the reload",
  );
  await page.screenshot({ path: "scripts/logging.png" });

  /* ---------------------------- 10. walk the loop back round to Day 1 */
  for (const label of ["Day 3 — Push", "Day 4 — Legs", "Day 1 — Pull"]) {
    await clickText("button", "Start next");
    await page.waitForFunction(
      (l) => document.querySelector("[data-log]")?.innerText.trim() === l,
      {},
      label,
    );
  }
  pass("started the next three sessions from the log screen");
  const four = await store("sessions");
  eq(four.length, 4, "four sessions in the loop");
  eq(four.find((s) => s.cycleNumber === 2)?.slotOrder, 1, "the fourth is cycle 2, slot 1");

  /* --------------------------------------- 11. copy the last matching session */
  await clickText("button", "Copy last");
  await page.waitForFunction(
    () => document.querySelectorAll('ul[data-list="sets"] li').length === 3,
  );
  pass("one tap copied all 3 sets from the last Day 1 — Pull");

  /* ----------------------------------- 12. ghost text: the number to beat */
  await addSet("Weighted Pull-up");
  has(await text('[role="dialog"] p'), "Last time: 6 reps · +20 kg", "last time line");
  eq(await readStepper("Reps", "placeholder"), "6", "ghost reps from last session");
  eq(await readStepper("Added weight", "placeholder"), "20", "ghost weight");
  await clickText('[role="dialog"] button', "Delete set");
  await sheetGone();

  /* ------------------------------------------------------ 13. mark skipped */
  await clickText("button", "Mark skipped");
  await page.waitForFunction(() => document.body.innerText.includes("Marked skipped"));
  eq(
    (await store("sessions")).filter((s) => s.status === "skipped").length,
    1,
    "session marked skipped",
  );
  await clickText("button", "Mark done");
  await page.waitForFunction(() => !document.body.innerText.includes("Marked skipped"));
  pass("and marked done again");

  /* ------------------------------------- 14. delete needs a second tap */
  await clickText("button", "Delete session");
  has(await body(), "Tap again to delete", "delete asks twice");
  await clickText("button", "Tap again to delete");
  await page.waitForFunction(
    () => document.querySelector("[data-log]")?.innerText.trim() === "Day 4 — Legs",
  );
  eq((await store("sessions")).length, 3, "session deleted, the other three kept");
  eq((await store("sets")).length, 3, "its copied sets went with it");
} catch (err) {
  fail(err.message);
} finally {
  await browser.close();
}

if (bad) process.exitCode = 1;
console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
