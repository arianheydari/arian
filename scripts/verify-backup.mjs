// Sprint 4 verification. The gate is the risk in PLAN.md section 9: clearing
// browser data deletes everything. So this logs real work, checks the records
// and the history screen, writes a backup, DELETES the whole database, and
// restores it. Nothing may be lost.
// Run with the production server up: node scripts/verify-backup.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
// SUPABASE.md section 14. This script resets and reads the app's data through
// IndexedDB, which the app no longer uses: storage is Supabase, behind a login.
// Rewriting it needs a decision this file cannot make on its own -- which account
// it is allowed to wipe, and where its password comes from. Until that is made
// it stops here rather than reporting a pass it did not earn.
console.error("BLOCKED verify:backup -- drives IndexedDB, which this app no longer uses.");
console.error("        Rewrite it against Supabase first. See SUPABASE.md section 14.");
process.exit(1);

import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://localhost:3000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const DOWNLOADS = fs.mkdtempSync(path.join(os.tmpdir(), "arian-backup-"));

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

const cdp = await page.createCDPSession();
await cdp.send("Browser.setDownloadBehavior", {
  behavior: "allow",
  downloadPath: DOWNLOADS,
  eventsEnabled: true,
});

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

/* Steppers take their id from React, so they are found by their label text.
   Typing and committing are separate steps: the stepper commits on blur. */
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

const store = (name) =>
  page.evaluate(
    (n) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("arian");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const all = req.result.transaction(n, "readonly").objectStore(n).getAll();
          all.onsuccess = () => resolve(JSON.parse(JSON.stringify(all.result)));
          all.onerror = () => reject(all.error);
        };
      }),
    name,
  );

/** Adds a set through the real two-step sheet: pick the lift, then the numbers. */
const addSet = async (exercise, { reps, addedKg }) => {
  await clickText("button", "Add set");
  await waitSheet("Add set");
  await clickText('[role="dialog"] button', exercise);
  await waitSheet(exercise);
  await setStepper("Reps", String(reps));
  await setStepper("Added weight", String(addedKg));
  await clickText('[role="dialog"] button', "Done");
  await sheetGone();
};

/** Chrome writes a .crdownload first, so the newest finished file is taken. */
const waitForDownload = async (ext) => {
  for (let i = 0; i < 60; i++) {
    const files = fs
      .readdirSync(DOWNLOADS)
      .filter((f) => f.endsWith(ext))
      .map((f) => path.join(DOWNLOADS, f));
    if (files.length > 0) return files.sort()[files.length - 1];
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no ${ext} file downloaded into ${DOWNLOADS}`);
};

try {
  /* --------------------------------------------------- 1. a program to log */
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await clickText("button", "New program");
  await page.waitForSelector("#program-name");
  await page.type("#program-name", "Backup Test");
  await clickText('[role="dialog"] button', "Start program");
  await sheetGone();
  pass("program created");

  /* --------------------------------------- 2. a session with a real record */
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-next]");
  await clickText("button", "Start session");
  await page.waitForSelector("[data-log]");
  await setStepper("Bodyweight", "80");

  await addSet("Weighted Pull-up", { reps: 5, addedKg: 10 });
  await page.waitForSelector("[data-pr-banner]");
  has(
    await text("[data-pr-banner]"),
    "Personal record",
    "first working set is a record",
  );
  // 80 + 10 = 90 kg total load, 5 reps: 90 x (1 + 5/30) = 105 kg.
  has(await text("[data-pr-banner]"), "105 kg", "e1RM on total load, not on the plate");

  /* ---------------------------- 3. a heavier set beats it, a lighter one does not */
  await addSet("Weighted Pull-up", { reps: 5, addedKg: 20 });
  await page.waitForFunction(() =>
    document.querySelector("[data-pr-banner]")?.innerText.includes("116.7"),
  );
  pass("a heavier set takes the record: 100 x (1 + 5/30) = 116.7 kg");

  await addSet("Weighted Pull-up", { reps: 3, addedKg: 15 });
  await page.waitForFunction(() => !document.querySelector("[data-pr-banner]"));
  pass("a weaker set is not a record");

  const prBadges = await page.$$eval("[data-pr]", (els) => els.length);
  eq(prBadges, 2, "two of the three sets carry a PR badge");

  /* ------------------------------------------------ 4. history lists it all */
  await page.goto(BASE + "/history", { waitUntil: "networkidle0" });
  await page.waitForSelector('ul[data-list="history"] li');
  eq(
    await page.$$eval('ul[data-list="history"] li', (els) => els.length),
    1,
    "history shows the session",
  );
  has(await text('ul[data-list="history"]'), "3 working", "history counts the sets");

  /* -------------------------------------- 5. a backdated session, then edit */
  await clickText("button", "Add a session I forgot");
  await waitSheet("Add past session");
  await setInput("#session-date", "2026-08-01");
  await clickText('[role="dialog"] button', "Log session");
  await page.waitForSelector("[data-log]");
  pass("a forgotten session opens straight into its own log screen");

  await setStepper("Bodyweight", "78");
  await page.waitForSelector("#session-date-edit");
  eq(
    await page.$eval("#session-date-edit", (el) => el.value),
    "2026-08-01",
    "the past session keeps its backdated date, and it is editable",
  );
  await clickText("button", "Back to history");
  await page.waitForSelector('ul[data-list="history"] li');
  eq(
    await page.$$eval('ul[data-list="history"] li', (els) => els.length),
    2,
    "both sessions are in history",
  );

  const order = await page.$$eval('ul[data-list="history"] li', (els) =>
    els.map((e) => e.innerText.split("\n")[0]),
  );
  pass("newest first: " + order.join(" | "));

  /* -------------------------------------------------- 6. the records screen */
  await clickText('[role="radiogroup"] button', "Records");
  await page.waitForSelector('ul[data-list="records"] li');
  has(await text('ul[data-list="records"]'), "116.7 kg", "records show the best e1RM");
  await clickText('ul[data-list="records"] button', "Weighted Pull-up");
  await waitSheet("Weighted Pull-up");
  has(await body(), "2 records from 3 working sets", "the per-exercise PR list");
  await page.keyboard.press("Escape");
  await sheetGone();

  /* ------------------------------------------------- 7. what is in there now */
  const before = {
    exercises: (await store("exercises")).length,
    programs: (await store("programs")).length,
    sessions: (await store("sessions")).length,
    sets: (await store("sets")).length,
  };
  eq(before.sessions, 2, "sessions before backup");
  eq(before.sets, 3, "sets before backup");

  /* ---------------------------------------------------------- 8. the backup */
  await page.goto(BASE + "/settings", { waitUntil: "networkidle0" });
  await clickText("button", "Export backup");
  const file = await waitForDownload(".json");
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  pass("backup file written: " + path.basename(file));
  eq(saved.app, "arian", "file is stamped as an Arian backup");
  eq(saved.sessions.length, before.sessions, "sessions in the file");
  eq(saved.sets.length, before.sets, "sets in the file");
  eq(saved.exercises.length, before.exercises, "exercises in the file");

  await page.waitForFunction(() =>
    document.querySelector("[data-result]")?.innerText.includes("Backup written"),
  );
  pass("the app confirms the backup");

  /* -------------------------------------------------------------- 9. the CSV */
  await clickText("button", "Export sets as CSV");
  const csvFile = await waitForDownload(".csv");
  const csv = fs.readFileSync(csvFile, "utf8").trim().split("\r\n");
  eq(csv.length, before.sets + 1, "CSV has a header and one row per set");
  has(csv[0], "totalLoadKg", "CSV header carries the computed load");
  has(csv[1], '"90"', "CSV row carries body plus plate, not just the plate");

  /* -------------------------- 10. wipe it. This is the risk being tested. */
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.deleteDatabase("arian");
        req.onsuccess = resolve;
        req.onerror = resolve;
        req.onblocked = resolve;
      }),
  );
  await page.goto(BASE + "/history", { waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.body.innerText.includes("No sessions yet"));
  pass("browser data cleared: every session is gone");

  /* ----------------------------------------------------------- 11. restore */
  await page.goto(BASE + "/settings", { waitUntil: "networkidle0" });
  const input = await page.waitForSelector("#restore-file");
  await input.uploadFile(file);
  await page.waitForSelector("[data-pending]");
  has(await text("[data-pending]"), path.basename(file), "file chosen, waiting");

  await clickText("button", "Replace everything with this file");
  await page.waitForFunction(() =>
    document.querySelector("[data-result]")?.innerText.includes("Restored"),
  );

  const after = {
    exercises: (await store("exercises")).length,
    programs: (await store("programs")).length,
    sessions: (await store("sessions")).length,
    sets: (await store("sets")).length,
  };
  for (const key of Object.keys(before)) {
    eq(after[key], before[key], `${key} restored`);
  }

  /* ------------------------------------- 12. and it is real data, not counts */
  await page.goto(BASE + "/history", { waitUntil: "networkidle0" });
  await page.waitForSelector('ul[data-list="history"] li');
  eq(
    await page.$$eval('ul[data-list="history"] li', (els) => els.length),
    2,
    "both sessions came back",
  );
  has(await text('ul[data-list="history"]'), "78 kg", "the edited bodyweight came back");

  await clickText('[role="radiogroup"] button', "Records");
  await page.waitForSelector('ul[data-list="records"] li');
  has(
    await text('ul[data-list="records"]'),
    "116.7 kg",
    "the record survived the wipe and the restore",
  );

  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-log]");
  const badges = await page.$$eval("[data-pr]", (els) => els.length);
  eq(badges, 2, "PR badges are back on the restored session");
  await page.screenshot({ path: "scripts/backup.png" });

  /* --------------------------- 13. a bad file is refused, not half-swallowed */
  const junk = path.join(DOWNLOADS, "not-a-backup.json");
  fs.writeFileSync(junk, JSON.stringify({ app: "something-else" }));
  await page.goto(BASE + "/settings", { waitUntil: "networkidle0" });
  const input2 = await page.waitForSelector("#restore-file");
  await input2.uploadFile(junk);
  await clickText("button", "Replace everything with this file");
  await page.waitForSelector("[data-result]");
  has(await text("[data-result]"), "not an Arian backup", "a wrong file is refused");
  eq((await store("sessions")).length, 2, "and the data is untouched");
} catch (err) {
  fail(err.message);
} finally {
  await browser.close();
}

if (bad) process.exitCode = 1;
console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
