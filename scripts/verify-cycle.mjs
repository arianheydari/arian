// Sprint 2 verification. Drives Programs and Today in real Chrome.
// The sprint gate: log 7 sessions on scattered dates and confirm the cycle
// number is right at every step, with rest slots skipped automatically.
// Run with the production server up: node scripts/verify-cycle.mjs
// SUPABASE.md section 14. This script resets and reads the app's data through
// IndexedDB, which the app no longer uses: storage is Supabase, behind a login.
// Rewriting it needs a decision this file cannot make on its own -- which account
// it is allowed to wipe, and where its password comes from. Until that is made
// it stops here rather than reporting a pass it did not earn.
console.error("BLOCKED verify:cycle -- drives IndexedDB, which this app no longer uses.");
console.error("        Rewrite it against Supabase first. See SUPABASE.md section 14.");
process.exit(1);

import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://localhost:3000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

// Default loop is Pull / Rest / Push / Legs / Rest, so work slots are 1, 3, 4.
// Dates are deliberately scattered: the loop must not care about weekdays.
const LOG = [
  { date: "2026-01-05", cycle: 1, slot: 1 },
  { date: "2026-01-07", cycle: 1, slot: 3 },
  { date: "2026-01-10", cycle: 1, slot: 4 },
  { date: "2026-01-11", cycle: 2, slot: 1 },
  { date: "2026-01-15", cycle: 2, slot: 3 },
  { date: "2026-01-17", cycle: 2, slot: 4 },
  { date: "2026-01-22", cycle: 3, slot: 1 },
];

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

const click = async (sel) => {
  const hit = await page.$$eval(sel, (els) => {
    if (els[0]) els[0].click();
    return els.length > 0;
  });
  if (!hit) throw new Error(`no element matching ${sel}`);
};

// React listens to the native input event, so setting .value alone is ignored.
const setInput = (sel, value) =>
  page.$eval(
    sel,
    (el, v) => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set;
      setter.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    value,
  );

const text = (sel) => page.$eval(sel, (el) => el.innerText.trim());
const sheetGone = () => page.waitForSelector('[role="dialog"]', { hidden: true });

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

try {
  /* ---------------------------------------------- 1. create, with the seed loop */
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await clickText("button", "New program");
  await page.waitForSelector("#program-name");
  await page.type("#program-name", "Cycle Test");
  await setInput("#program-start", "2026-01-05");
  await setInput("#program-target", "4");
  await clickText('[role="dialog"] button', "Start program");
  await sheetGone();
  await page.waitForSelector('ul[data-list="slots"]');

  const slots = await page.$$eval('ul[data-list="slots"] li', (els) =>
    els.map((el) => el.innerText.replace(/\n/g, " · ")),
  );
  eq(slots.length, 5, "default loop has 5 slots");
  const want = ["Day 1 · Pull", "Day 2 · Rest", "Day 3 · Push", "Day 4 · Legs", "Day 5 · Rest"];
  if (slots.join(" | ") === want.join(" | ")) pass("seeded loop: " + slots.join(", "));
  else fail("seeded loop wrong: " + slots.join(", "));

  /* ------------------------------------- 2. log 7 sessions on scattered dates */
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-next]");
  eq(await text("[data-next]"), "Day 1 — Pull", "first session next up");

  for (const entry of LOG) {
    await clickText("button", "Other slot or date");
    await page.waitForSelector("#session-date");
    await setInput("#session-date", entry.date);
    await clickText('[role="dialog"] button', "Log session");
    await sheetGone();
  }

  const logged = (await store("sessions")).sort(
    (a, b) => new Date(a.date) - new Date(b.date) || a.slotOrder - b.slotOrder,
  );
  eq(logged.length, 7, "sessions stored");

  let wrong = 0;
  logged.forEach((s, i) => {
    const w = LOG[i];
    if (s.cycleNumber !== w.cycle || s.slotOrder !== w.slot) {
      wrong++;
      fail(
        `session ${i + 1} (${w.date}): got cycle ${s.cycleNumber} slot ${s.slotOrder}, ` +
          `want cycle ${w.cycle} slot ${w.slot}`,
      );
    }
  });
  if (!wrong)
    pass(
      "cycle and slot right for all 7: " +
        logged.map((s) => `C${s.cycleNumber}S${s.slotOrder}`).join(" "),
    );

  // Rest slots exist in the loop but must never become a session.
  if (logged.every((s) => s.slotOrder !== 2 && s.slotOrder !== 5))
    pass("rest slots skipped automatically: no session on slot 2 or 5");
  else fail("a rest slot was logged as a session");

  eq(await text("[data-next]"), "Day 3 — Push", "next up after 7 sessions");
  // The cycle number moved off the card and into the screen masthead.
  const cycleLine = await page.$eval("[data-masthead]", (el) => el.innerText);
  has(cycleLine, "Cycle 3", "next up cycle, read off the masthead");

  // 17 days from 5 Jan to 22 Jan, over 2 completed cycles, planned 5.
  // Matched case-insensitively: the label is uppercased by the stylesheet,
  // so innerText hands it back as "DAYS PER CYCLE".
  const pace = await page.$$eval("section", (els) =>
    els
      .find((e) => e.innerText.toLowerCase().includes("days per cycle"))
      ?.innerText.replace(/\n/g, " "),
  );
  if (pace && pace.includes("8.5") && pace.includes("3.5"))
    pass("consistency: " + pace);
  else fail("consistency wrong: " + pace);

  await page.screenshot({ path: "scripts/cycle.png" });

  /* --------------------------------------------------- 3. manual slot override */
  await clickText("button", "Other slot or date");
  await page.waitForSelector("[data-pick]");

  await click('[data-pick="1"]');
  const back = await text('[data-pick="1"]');
  if (back.includes("cycle 4")) pass("override backwards to Day 1 moves to cycle 4");
  else fail("override backwards gave: " + back.replace(/\n/g, " "));

  await click('[data-pick="4"]');
  const fwd = await text('[data-pick="4"]');
  if (fwd.includes("cycle 3")) pass("override forwards to Day 4 stays in cycle 3");
  else fail("override forwards gave: " + fwd.replace(/\n/g, " "));

  await setInput("#session-date", "2026-01-24");
  await clickText('[role="dialog"] button', "Log session");
  await sheetGone();
  eq(await text("[data-next]"), "Day 1 — Pull", "next up after skipping ahead to Day 4");

  /* ------------------------------- 4. edit the loop without breaking history */
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await page.waitForSelector('ul[data-list="slots"]');

  // Eight sessions, furthest position C3 slot 4, so the loop is in cycle 4.
  const counted = await text("[data-summary]");
  if (counted.includes("3 cycles done")) pass("cycles completed: " + counted);
  else fail("cycles completed wrong: " + counted);

  await clickText('ul[data-list="slots"] button', "Day 4");
  await page.waitForSelector("#slot-label");
  await page.focus("#slot-label");
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await page.keyboard.type("Lower");
  await clickText('[role="dialog"] button', "Save");
  await sheetGone();

  const renamed = await page.$$eval('ul[data-list="slots"] li', (els) =>
    els.map((el) => el.innerText.split("\n")[0]),
  );
  if (renamed.includes("Lower")) pass("slot renamed in the template");
  else fail("rename did not stick: " + renamed.join(", "));

  const snaps = (await store("sessions"))
    .filter((s) => s.slotOrder === 4)
    .map((s) => s.slotLabelSnap);
  if (snaps.length && snaps.every((s) => s === "Day 4 — Legs"))
    pass(`history immutable: ${snaps.length} past sessions still read "Day 4 — Legs"`);
  else fail("history changed with the template: " + snaps.join(", "));

  // Reorder: swapping two slots must keep every label and kind intact.
  await page.$$eval('button[aria-label="Move Day 5 up"]', (els) => els[0]?.click());
  await page.waitForFunction(
    () =>
      document.querySelectorAll('ul[data-list="slots"] li')[3]?.innerText.startsWith("Day 5"),
  );
  const reordered = await page.$$eval('ul[data-list="slots"] li', (els) =>
    els.map((el) => el.innerText.split("\n")[0]),
  );
  eq(reordered.join(","), "Day 1,Day 2,Day 3,Day 5,Lower", "reordered loop");

  // Moved back, so the finish count below is read against the original loop.
  await page.$$eval('button[aria-label="Move Day 5 down"]', (els) => els[0]?.click());
  await page.waitForFunction(
    () =>
      document.querySelectorAll('ul[data-list="slots"] li')[3]?.innerText.startsWith("Lower"),
  );
  pass("reorder undone: Lower back in slot 4");

  // Add then remove, so the loop is back to five slots for the finish check.
  await clickText("button", "Add slot");
  await page.waitForSelector("#slot-label");
  await clickText('[role="dialog"] button', "Add slot");
  await sheetGone();
  await page.waitForFunction(
    () => document.querySelectorAll('ul[data-list="slots"] li').length === 6,
  );
  pass("added a slot mid-program");

  await clickText('ul[data-list="slots"] button', "Day 6");
  await page.waitForSelector('[role="dialog"]');
  await clickText('[role="dialog"] button', "Remove slot");
  await sheetGone();
  await page.waitForFunction(
    () => document.querySelectorAll('ul[data-list="slots"] li').length === 5,
  );
  pass("removed a slot mid-program");

  eq((await store("sessions")).length, 8, "sessions untouched by loop edits");

  /* ------------------------------------------------------ 5. finish the program */
  await clickText("button", "Finish program");
  await page.waitForSelector("#program-end");
  const summary = await text('[role="dialog"] p');
  if (summary.includes("3 cycles completed")) pass("finish summary: " + summary.split(".")[0]);
  else fail("finish summary wrong: " + summary);

  await setInput("#program-end", "2026-01-24");
  await clickText('[role="dialog"] button', "Finish");
  await sheetGone();
  await page.waitForSelector('ul[data-list="finished"]');

  const [prog] = await store("programs");
  const end = prog.endDate ? new Date(prog.endDate) : null;
  if (prog.status === "finished" && end && end.getDate() === 24 && end.getMonth() === 0)
    pass(`program finished, end date stored: ${end.toDateString()}`);
  else fail(`program not finished properly: ${prog.status} / ${prog.endDate}`);

  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  const today = await text("main");
  if (today.includes("No program yet")) pass("Today falls back to the empty state");
  else fail("Today still shows a program after finishing");
} catch (err) {
  fail(err.message);
} finally {
  await browser.close();
}

if (bad) process.exitCode = 1;
console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
