// Sprint 6 verification. The gate in PLAN.md is "print a full program report
// to PDF, read it on paper", so this logs a real block, switches the page to
// print media, and checks the document that a printer would actually receive.
//
// What "correct on paper" means here:
//
//   1. Nothing that exists to be tapped survives. The app bar, the tab bar and
//      every button are navigation, and paper cannot be navigated.
//   2. The tables behind "Show the numbers" are open. A value locked behind a
//      gesture is a value lost on paper, and those tables are the reason the
//      charts are allowed to stay quiet.
//   3. The sheet says what it is. A print header with the program and the day
//      it was taken, a footer with the rule every number obeyed.
//   4. Nothing is wider than the page and no card is taller than one, so no
//      chart is cut in half by a page break.
//
// A4 portrait with the 14mm / 12mm margins from globals.css leaves
// 186mm x 269mm of paper, which is 703 x 1016 css px at 96dpi. The viewport is
// set to exactly that, so anything that overflows the viewport overflows paper.
//
// Run with the production server up: node scripts/verify-print.mjs
import { writeFileSync } from "node:fs";
// SUPABASE.md section 14. This script resets and reads the app's data through
// IndexedDB, which the app no longer uses: storage is Supabase, behind a login.
// Rewriting it needs a decision this file cannot make on its own -- which account
// it is allowed to wipe, and where its password comes from. Until that is made
// it stops here rather than reporting a pass it did not earn.
console.error("BLOCKED verify:print -- drives IndexedDB, which this app no longer uses.");
console.error("        Rewrite it against Supabase first. See SUPABASE.md section 14.");
process.exit(1);

import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://localhost:3000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

/** The printable area of A4 at 96dpi, inside the margins the print sheet sets. */
const PAGE_W = 703;
const PAGE_H = 1016;

let bad = 0;
const fail = (msg) => {
  console.error("FAIL " + msg);
  bad++;
};
const pass = (msg) => console.log("pass " + msg);
const ok = (cond, msg) => (cond ? pass(msg) : fail(msg));
const eq = (got, want, what) =>
  got === want ? pass(`${what}: ${got}`) : fail(`${what}: got ${got}, want ${want}`);
const has = (got, want, what) => {
  const flat = String(got).replace(/\s+/g, " ").trim();
  if (flat.includes(want)) pass(`${what}: "${want}"`);
  else fail(`${what}: "${flat.slice(0, 160)}" has no "${want}"`);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--lang=en-US"],
});

const page = await browser.newPage();
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2 });

/* ------------------------------------------------- driving the real screens */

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
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(
        el,
        v,
      );
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    value,
  );

const setStepper = async (label, value) => {
  const found = await page.evaluate(
    (l, v) => {
      const lab = [...document.querySelectorAll("label")].find(
        (e) => e.textContent.trim() === l,
      );
      const el = lab && lab.parentElement.querySelector("input");
      if (!el) return false;
      el.focus();
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(
        el,
        v,
      );
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.blur();
      return true;
    },
    label,
    value,
  );
  if (!found) throw new Error(`no stepper labelled "${label}"`);
};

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

/* ------------------------------------------------------- reading the paper */

/** Every box a printer would draw, with the size and visibility it would get. */
const printBoxes = (selector) =>
  page.$$eval(selector, (els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        name: el.getAttribute("data-chart") ?? el.innerText.trim().slice(0, 40),
        w: Math.round(r.width),
        h: Math.round(r.height),
        shown: cs.display !== "none" && cs.visibility !== "hidden" && r.height > 0,
      };
    }),
  );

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

  /* ------------------ 1. a block worth printing: 3 lifts, 3 cycles, 8 days */
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await clickText("button", "New program");
  await page.waitForSelector("#program-name");
  await page.type("#program-name", "Winter Block 1");
  await clickText('[role="dialog"] button', "Start program");
  await sheetGone();

  await logSession(1, "2026-06-01", 80, [
    { exercise: "Weighted Pull-up", reps: 5, addedKg: 10, rpe: 8 },
  ]);
  await logSession(3, "2026-06-03", 80, [{ exercise: "Weighted Dip", reps: 5, addedKg: 0 }]);
  await logSession(4, "2026-06-04", 80, [{ exercise: "Push-up", reps: 10, addedKg: 0 }]);
  await logSession(1, "2026-06-08", 80, [
    { exercise: "Weighted Pull-up", reps: 5, addedKg: 20, rpe: 7 },
  ]);
  await logSession(3, "2026-06-10", 80, [{ exercise: "Weighted Dip", reps: 5, addedKg: 5 }]);
  await logSession(4, "2026-06-11", 80, [{ exercise: "Push-up", reps: 10, addedKg: 0 }]);
  await logSession(1, "2026-06-13", 80, [
    { exercise: "Weighted Pull-up", reps: 5, addedKg: 30, rpe: 7 },
  ]);
  pass("7 sessions logged across 3 cycles, the same block sprint 5 checked");

  /* -------------------------------------------- 2. switch to print media */
  await page.goto(BASE + "/report", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-report]");
  await page.setViewport({ width: PAGE_W, height: PAGE_H });
  await page.emulateMediaType("print");
  // One frame for the print sheet to settle before anything is measured.
  await page.evaluate(() => new Promise(requestAnimationFrame));

  /* ------------------------------------- 3. the screen chrome is not there */
  const chrome = await page.evaluate(() => {
    /* A box with no height is not on the paper, whichever ancestor hid it. */
    const shown = (el) => Boolean(el) && el.getBoundingClientRect().height > 0;
    return {
      appBar: shown(document.querySelector("body > header")),
      tabBar: shown(document.querySelector("body > nav")),
      buttons: [...document.querySelectorAll("button")].filter(shown).length,
      summaries: [...document.querySelectorAll("summary")].filter(shown).length,
      screenTitle: shown(document.querySelector("h1")),
    };
  });
  ok(!chrome.appBar, "the app bar is not printed");
  ok(!chrome.tabBar, "the tab bar is not printed");
  eq(chrome.buttons, 0, "buttons printed");
  eq(chrome.summaries, 0, '"Show the numbers" toggles printed');
  ok(!chrome.screenTitle, 'the tab name "Report" is not the document title');

  /* ---------------------------------------- 4. the header and the footer */
  const printOnly = await page.$$eval(
    "[data-print-header], [data-print-footer]",
    (els) =>
      els
        .filter((el) => getComputedStyle(el).display !== "none")
        .map((el) => el.innerText.replace(/\s+/g, " ").trim()),
  );
  eq(printOnly.length, 2, "the masthead and the footer are both on the sheet");
  // Read back as it is drawn: the eyebrow is uppercased by the stylesheet.
  has(printOnly[0] ?? "", "ARIAN · WEIGHTED CALISTHENICS TRAINING LOG", "the masthead");
  has(printOnly[0] ?? "", "Winter Block 1 — interim report", "an unfinished block says interim");
  has(printOnly[0] ?? "", "Printed", "the day the sheet was taken");
  has(printOnly[1] ?? "", "body plus plate", "the footer repeats the core promise");

  /* -------------------------- 5. every chart's numbers are on the paper */
  const tables = await page.$$eval("[data-chart]", (cards) =>
    cards
      // The screen keeps a picker version of the ladder that paper never gets.
      .filter((c) => c.getBoundingClientRect().height > 0)
      .map((c) => {
        const t = c.querySelector("table");
        return {
          chart: c.getAttribute("data-chart"),
          rows: t ? t.querySelectorAll("tbody tr").length : 0,
          visible: t ? t.getBoundingClientRect().height > 0 : false,
        };
      }),
  );
  // Five charts drawn once, plus one strength ladder per lift: 3 lifts here.
  eq(tables.length, 8, "charts on the sheet");
  eq(
    tables.filter((t) => t.chart.startsWith("Strength ladder —")).length,
    3,
    "one ladder per lift, since paper cannot press a chip",
  );
  for (const t of tables) {
    if (t.rows === 0) pass(`${t.chart}: nothing logged for it, so no table to print`);
    else ok(t.visible, `${t.chart}: its ${t.rows} numbers are printed, not behind a toggle`);
  }

  /* ------------------------------------ 6. nothing overflows a sheet of A4 */
  const overflow = await page.evaluate(
    (w) => document.documentElement.scrollWidth - w,
    PAGE_W,
  );
  ok(overflow <= 0, `the document fits the ${PAGE_W}px printable width (over by ${overflow})`);

  const cards = await printBoxes("[data-report] > section, [data-chart]");
  for (const c of cards) {
    if (!c.shown) continue;
    ok(c.w <= PAGE_W, `${c.name || c.tag} is ${c.w}px wide, within the page`);
    ok(
      c.h <= PAGE_H,
      `${c.name || c.tag} is ${c.h}px tall, so "break-inside: avoid" can keep it whole`,
    );
  }

  /* ------------------------------------------- 7. the sheet, page by page */
  const sheetH = await page.evaluate(() => document.documentElement.scrollHeight);
  const sheets = Math.min(Math.ceil(sheetH / PAGE_H), 8);
  for (let i = 0; i < sheets; i++) {
    await page.evaluate((y) => window.scrollTo(0, y), i * PAGE_H);
    await page.screenshot({ path: `scripts/print-${i + 1}.png` });
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  pass(`the paper layout written to scripts/print-1..${sheets}.png`);

  /* ----------------------------------------------------- 8. the PDF itself */
  await page.emulateMediaType(null);
  const pdf = await page.pdf({
    printBackground: true,
    // The @page rule in globals.css owns the size and the margins.
    preferCSSPageSize: true,
  });
  writeFileSync("scripts/report.pdf", pdf);
  ok(pdf.length > 20_000, `PDF written to scripts/report.pdf (${Math.round(pdf.length / 1024)} kB)`);
  ok(
    Buffer.from(pdf.subarray(0, 5)).toString() === "%PDF-",
    "and it really is a PDF",
  );

  // The page objects are listed uncompressed in a Chrome PDF, so they count.
  const pages = (Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  // Eight charts, each with its numbers under it, is a document rather than a
  // page. The bound is here to catch a runaway layout, not to cap the report.
  ok(pages >= 4 && pages <= 12, `the report is ${pages} A4 pages`);

  console.log(
    "\nNow the part no script can do: open scripts/report.pdf, print it, and read it.",
  );
} catch (err) {
  fail(err.message);
} finally {
  await browser.close();
}

if (bad) process.exitCode = 1;
console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
