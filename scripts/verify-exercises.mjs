// Sprint 1 verification. Drives the Exercises screen in real Chrome:
// seed, add, rename, archive, restore. The archive check is the sprint gate:
// the exercise must leave the picker list and keep every field.
// Run with the production server up: node scripts/verify-exercises.mjs
// SUPABASE.md section 14. This script resets and reads the app's data through
// IndexedDB, which the app no longer uses: storage is Supabase, behind a login.
// Rewriting it needs a decision this file cannot make on its own -- which account
// it is allowed to wipe, and where its password comes from. Until that is made
// it stops here rather than reporting a pass it did not earn.
console.error("BLOCKED verify:exercises -- drives IndexedDB, which this app no longer uses.");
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

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox"],
});

const page = await browser.newPage();
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2 });

const names = (which) =>
  page.$$eval(`ul[data-list="${which}"] li`, (els) =>
    els.map((el) => el.querySelector("span")?.textContent ?? ""),
  );

const rowText = (which, name) =>
  page.$$eval(
    `ul[data-list="${which}"] li`,
    (els, n) => els.find((el) => el.innerText.includes(n))?.innerText ?? "",
    name,
  );

// Clicked inside the page, not by screen coordinates: the fixed tab bar covers
// the bottom of the list and would swallow a real mouse click.
const clickText = async (sel, text) => {
  const hit = await page.$$eval(
    sel,
    (els, t) => {
      const el = els.find((e) => e.innerText.includes(t));
      if (el) el.click();
      return Boolean(el);
    },
    text,
  );
  if (!hit) throw new Error(`no ${sel} containing "${text}"`);
};

const sheetGone = () => page.waitForSelector('[role="dialog"]', { hidden: true });

try {
  await page.goto(BASE + "/exercises", { waitUntil: "networkidle0" });
  await page.waitForSelector('ul[data-list="active"]');

  // 1. Seed.
  const seeded = await names("active");
  if (seeded.length === 7) pass(`7 default exercises seeded: ${seeded.join(", ")}`);
  else fail(`expected 7 seeded exercises, got ${seeded.length}`);

  // 2. Add, with a non-default measure and factor.
  await clickText("button", "Add exercise");
  await page.waitForSelector("#exercise-name");
  await page.type("#exercise-name", "Ring Support Hold");
  await clickText('[role="radio"]', "Core");
  await clickText('[role="radio"]', "Seconds");
  await page.focus('[role="dialog"] input[inputmode="decimal"]');
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await page.keyboard.type("0.65");
  await page.keyboard.press("Tab");
  await clickText('[role="dialog"] button', "Add exercise");
  await sheetGone();

  if ((await names("active")).includes("Ring Support Hold")) pass("added an exercise");
  else fail("new exercise did not appear");

  const added = await rowText("active", "Ring Support Hold");
  if (added.includes("seconds") && added.includes("×0.65"))
    pass("measure and bodyweight factor saved: " + added.replace(/\n/g, " · "));
  else fail("measure or factor wrong: " + added);

  // 3. Rename.
  await clickText('ul[data-list="active"] button', "Ring Support Hold");
  await page.waitForSelector("#exercise-name");
  await page.focus("#exercise-name");
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await page.keyboard.type("Ring Support");
  await clickText('[role="dialog"] button', "Save");
  await sheetGone();

  if ((await names("active")).includes("Ring Support")) pass("renamed an exercise");
  else fail("rename did not stick");

  // 4. Archive. The sprint gate.
  await clickText('ul[data-list="active"] button', "Ring Support");
  await page.waitForSelector('[role="dialog"]');
  await clickText('[role="dialog"] button', "Archive");
  await sheetGone();
  await page.waitForSelector('ul[data-list="archived"]');

  const activeAfter = await names("active");
  if (!activeAfter.includes("Ring Support")) pass("archived: gone from the picker list");
  else fail("archived exercise is still in the picker list");
  if (activeAfter.length === 7) pass("picker is back to the 7 seeded exercises");
  else fail(`picker has ${activeAfter.length} rows, expected 7`);

  const kept = await rowText("archived", "Ring Support");
  if (kept.includes("seconds") && kept.includes("×0.65"))
    pass("archived row kept its data: " + kept.replace(/\n/g, " · "));
  else fail("archived row lost data: " + kept);

  // The row must still be a real record, not a tombstone.
  const stored = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("arian");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const all = req.result
            .transaction("exercises", "readonly")
            .objectStore("exercises")
            .getAll();
          all.onsuccess = () => resolve(all.result);
          all.onerror = () => reject(all.error);
        };
      }),
  );
  const row = stored.find((e) => e.name === "Ring Support");
  if (row && row.archived === true && row.bodyweightFactor === 0.65 && row.measure === "seconds")
    pass(`row survives in IndexedDB: ${stored.length} exercises stored, none deleted`);
  else fail("archived row missing or damaged in IndexedDB: " + JSON.stringify(row));

  // 5. Restore.
  await clickText('ul[data-list="archived"] button', "Restore");
  await page.waitForFunction(
    () => document.querySelectorAll('ul[data-list="active"] li').length === 8,
  );
  pass("restored: back in the picker list");

  await page.screenshot({ path: "scripts/exercises.png" });
  pass("screenshot written to scripts/exercises.png");
} catch (err) {
  fail(err.message);
} finally {
  await browser.close();
}

if (bad) process.exitCode = 1;
console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
