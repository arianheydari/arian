// Sprint 6 verification, the part that is not paper: the phone pass at 375px
// and the accessibility check from PLAN.md section 10.
//
// Three things are measured on every screen, with data behind them so the
// lists are real rather than empty:
//
//   Width      nothing may push the page sideways at 375px. A phone that
//              scrolls horizontally at the gym is a phone that mis-taps.
//   Contrast   every piece of text against the background actually behind it.
//              4.5:1 for normal text, 3:1 for large. The one exception is
//              placeholder ghost text, which is the last session's number and
//              is also written in full above the field.
//   Targets    44px minimum, 52px for steppers. Measured, not assumed.
//
// Focus rings are checked by tabbing to a control and reading the outline back.
//
// Run with the production server up: node scripts/verify-polish.mjs
// SUPABASE.md section 14. This script resets and reads the app's data through
// IndexedDB, which the app no longer uses: storage is Supabase, behind a login.
// Rewriting it needs a decision this file cannot make on its own -- which account
// it is allowed to wipe, and where its password comes from. Until that is made
// it stops here rather than reporting a pass it did not earn.
console.error("BLOCKED verify:polish -- drives IndexedDB, which this app no longer uses.");
console.error("        Rewrite it against Supabase first. See SUPABASE.md section 14.");
process.exit(1);

import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://localhost:3000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const ROUTES = ["/", "/history", "/report", "/exercises", "/programs", "/settings"];

let bad = 0;
const fail = (msg) => {
  console.error("FAIL " + msg);
  bad++;
};
const pass = (msg) => console.log("pass " + msg);
const ok = (cond, msg) => (cond ? pass(msg) : fail(msg));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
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
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(
        el,
        v,
      );
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    value,
  );

const setStepper = async (label, value) => {
  await page.evaluate(
    (l, v) => {
      const lab = [...document.querySelectorAll("label")].find(
        (e) => e.textContent.trim() === l,
      );
      const el = lab && lab.parentElement.querySelector("input");
      if (!el) return;
      el.focus();
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(
        el,
        v,
      );
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.blur();
    },
    label,
    value,
  );
};

const sheetGone = () => page.waitForSelector('[role="dialog"]', { hidden: true });
const waitSheet = (title) =>
  page.waitForFunction(
    (t) => document.querySelector('[role="dialog"]')?.getAttribute("aria-label") === t,
    {},
    title,
  );

/* --------------------------------------------------------- the a11y probes */

/**
 * Reads every piece of text on the page with the colour it is drawn in and the
 * background actually painted behind it, then returns the ones that fail WCAG.
 * The walk up the tree for a background is what makes this real: a token that
 * passes on white can still fail on the sunken grey a card sits on.
 */
const contrastFailures = () =>
  page.evaluate(() => {
    const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

    /* Tailwind writes opacity as color-mix(in oklab, ...), which comes back
       from getComputedStyle in whatever space the browser chose. Painting the
       colour and reading the pixel is the only parser that survives that. */
    const ctx = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    });
    const parse = (css) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].map((v, i) => (i === 3 ? v / 255 : v));
    };

    const lum = ([r, g, b]) =>
      0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
    const ratio = (a, b) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };

    /* The first ancestor that actually paints. Transparent boxes let the one
       behind them through, which is exactly what the eye sees. */
    const behind = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c.length >= 3 && (c[3] === undefined || c[3] > 0.5)) return c.slice(0, 3);
      }
      return [255, 255, 255];
    };

    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      const own = [...el.childNodes].some(
        (n) => n.nodeType === 3 && n.textContent.trim().length > 0,
      );
      if (!own) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (el.closest(".sr-only") || cs.clip === "rect(0px, 0px, 0px, 0px)") continue;
      if (el.getBoundingClientRect().height === 0) continue;

      const size = parseFloat(cs.fontSize);
      const weight = Number(cs.fontWeight) || 400;
      // WCAG large text: 24px, or 18.66px when bold.
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const need = large ? 3 : 4.5;
      const got = ratio(parse(cs.color).slice(0, 3), behind(el));
      if (got + 0.005 < need) {
        out.push({
          text: el.innerText.trim().slice(0, 40),
          color: cs.color,
          size,
          got: Math.round(got * 100) / 100,
          need,
        });
      }
    }
    return out;
  });

/** Anything meant to be tapped, with the box a thumb actually gets. */
const smallTargets = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, a[href], summary, [role="button"], label[for]')]
      .filter((el) => {
        const cs = getComputedStyle(el);
        return cs.display !== "none" && cs.visibility !== "hidden";
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          text: el.innerText.trim().slice(0, 30) || el.getAttribute("aria-label") || el.tagName,
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      })
      .filter((t) => t.h > 0 && (t.h < 44 || t.w < 44)),
  );

const overflow = () =>
  page.evaluate(() => ({
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    culprits: [...document.querySelectorAll("body *")]
      .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 60))
      .slice(0, 5),
  }));

try {
  /* ------------------------------------- 0. a clean database, then real data */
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

  /* ------------------------------ 1. every screen empty, before anything is
        logged. The empty state is the first thing this app ever shows. */
  for (const route of ROUTES) {
    await page.goto(BASE + route, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => !document.querySelector("[data-loading]"));
    const empty = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
    const hasEmptyState = await page.evaluate(
      () =>
        document.body.innerText.length > 40 &&
        !/^\s*$/.test(document.body.innerText.replace(/Arian|Today|History|Report|Exercises|Programs|Settings/g, "")),
    );
    ok(hasEmptyState, `${route} says something when there is no data: "${empty.slice(0, 60)}…"`);
  }

  /* ------------------------------------------- 2. a program and one session */
  await page.goto(BASE + "/programs", { waitUntil: "networkidle0" });
  await clickText("button", "New program");
  await page.waitForSelector("#program-name");
  await page.type("#program-name", "Winter Block 1");
  await clickText('[role="dialog"] button', "Start program");
  await sheetGone();

  await page.goto(BASE + "/history", { waitUntil: "networkidle0" });
  await clickText("button", "Add a session I forgot");
  await waitSheet("Add past session");
  await page.click('[data-pick="1"]');
  await setInput("#session-date", "2026-06-01");
  await setStepper("Bodyweight", "80");
  await clickText('[role="dialog"] button', "Log session");
  await page.waitForSelector("[data-log]");
  await clickText("button", "Add set");
  await waitSheet("Add set");
  await clickText('[role="dialog"] button', "Weighted Pull-up");
  await waitSheet("Weighted Pull-up");
  await setStepper("Reps", "5");
  await setStepper("Added weight", "10");
  await setStepper("RPE", "8");
  await clickText('[role="dialog"] button', "Done");
  await sheetGone();
  pass("a program and one logged session, so the screens have something in them");

  /* ------------------------------- 3. the pass itself, on every screen twice */
  for (const route of ROUTES) {
    await page.goto(BASE + route, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => !document.querySelector("[data-loading]"));

    const wide = await overflow();
    ok(
      wide.over <= 0,
      `${route}: no sideways scroll at 375px${wide.over > 0 ? ` (over by ${wide.over}px: ${wide.culprits.join(", ")})` : ""}`,
    );

    const contrast = await contrastFailures();
    ok(
      contrast.length === 0,
      `${route}: every text colour passes WCAG AA${
        contrast.length
          ? ` — ${contrast.map((c) => `"${c.text}" ${c.color} at ${c.got}:1, needs ${c.need}`).join("; ")}`
          : ""
      }`,
    );

    const small = await smallTargets();
    ok(
      small.length === 0,
      `${route}: every tap target is at least 44px${
        small.length ? ` — ${small.map((t) => `"${t.text}" ${t.w}x${t.h}`).join("; ")}` : ""
      }`,
    );

    await page.screenshot({
      path: `scripts/phone${route === "/" ? "-today" : route.replace("/", "-")}.png`,
      fullPage: true,
    });
  }

  /* ------------------------------------------------------- 4. the focus ring */
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await page.waitForFunction(() => !document.querySelector("[data-loading]"));
  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      width: parseFloat(cs.outlineWidth),
      style: cs.outlineStyle,
      color: cs.outlineColor,
    };
  });
  ok(
    ring.width >= 2 && ring.style !== "none",
    `keyboard focus draws a ${ring.width}px ${ring.style} ring on <${ring.tag}>`,
  );

  /* --------------------------------------- 5. the steppers are the big ones */
  await page.goto(BASE + "/history", { waitUntil: "networkidle0" });
  await clickText("button", "Add a session I forgot");
  await waitSheet("Add past session");
  const stepper = await page.evaluate(() => {
    const lab = [...document.querySelectorAll("label")].find(
      (e) => e.textContent.trim() === "Bodyweight",
    );
    const btn = lab.parentElement.querySelector("button");
    const r = btn.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  });
  ok(
    stepper.h >= 52 && stepper.w >= 52,
    `stepper buttons are ${stepper.w}x${stepper.h}, the 52px gym size`,
  );

  /* --------------------------- 6. the loading state, and the error state

     Both are states of one thing: the browser refusing to hand over storage.
     A private window or blocked site data is the realistic cause, so the two
     are provoked at the source. A database that never answers must leave the
     skeleton up; a database that refuses must land on the error screen. */
  const slow = await browser.newPage();
  await slow.setViewport({ width: 375, height: 812 });
  await slow.evaluateOnNewDocument(() => {
    // Never calls back. Dexie waits, so the screen must keep waiting too.
    indexedDB.open = () => ({ addEventListener() {}, removeEventListener() {} });
  });
  await slow.goto(BASE + "/report", { waitUntil: "domcontentloaded" });
  await slow.waitForSelector("[data-loading]", { timeout: 5000 });
  const skeleton = await slow.evaluate(() => ({
    busy: document.querySelector("[data-loading]").getAttribute("aria-busy"),
    said: document.body.innerText.includes("Loading"),
  }));
  ok(skeleton.busy === "true", "a database that never answers leaves a busy skeleton up");
  ok(skeleton.said, "and a screen reader is told it is loading");
  await slow.close();

  const broken = await browser.newPage();
  await broken.setViewport({ width: 375, height: 812 });
  await broken.evaluateOnNewDocument(() => {
    indexedDB.open = () => {
      throw new DOMException("storage is blocked in this browser", "SecurityError");
    };
  });
  await broken.goto(BASE + "/", { waitUntil: "networkidle0" });
  await broken.waitForFunction(
    () => document.body.innerText.includes("Storage is blocked"),
    { timeout: 5000 },
  );
  const errText = await broken.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  ok(
    errText.includes("still in this browser"),
    "a refused database lands on the storage screen, and it says the data is safe",
  );
  ok(errText.includes("Try again"), "with a way back");
  await broken.close();
} catch (err) {
  fail(err.message);
} finally {
  await browser.close();
}

if (bad) process.exitCode = 1;
console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
