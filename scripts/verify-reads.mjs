/*
 * The traffic check. Every read and write in this app is a network call now,
 * so what makes the log screen feel fast or slow is how many of them one tap
 * costs. This drives the real app and counts them.
 *
 * No account is touched. A session is seeded into localStorage and every
 * PostgREST call is answered from the fixture below, so this measures the
 * shape of the traffic, not the server. The fixture is a twelve-lift session,
 * because the reads worth watching are the ones that fan out per exercise and
 * a two-lift fixture hides them.
 *
 * Run with the production server up: node scripts/verify-reads.mjs
 * BASE=http://localhost:3000 points it at a dev server instead.
 */
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://localhost:3000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const REF = new URL(
  fs.readFileSync(".env.local", "utf8").match(/NEXT_PUBLIC_SUPABASE_URL=(\S+)/)[1],
).hostname.split(".")[0];

/*
 * Budgets, not exact counts. They are what these screens cost once the reads
 * were grouped and the live queries were keyed to the tables they read. A
 * change that pushes one over has put a round trip back into the gym, and
 * should say why in its commit rather than move the number.
 */
const BUDGET = {
  "open the log screen": 14,
  "one tap on + bodyweight": 8,
  "five fast taps": 36,
  "open the report": 8,
};

let bad = 0;
const fail = (msg) => {
  console.error("FAIL " + msg);
  bad++;
};
const pass = (msg) => console.log("pass " + msg);

const within = (what, n) => {
  const max = BUDGET[what];
  if (n <= max) pass(`${what}: ${n} requests (budget ${max})`);
  else fail(`${what}: ${n} requests, over the budget of ${max}`);
};

/* ------------------------------------------------------------- the fixture */

const PROGRAM = {
  id: "p1",
  user_id: "u1",
  name: "Block A",
  slots: [
    { order: 1, label: "Day 1", kind: "work", category: "pull" },
    { order: 2, label: "Day 2", kind: "work", category: "push" },
  ],
  start_date: "2026-08-01T00:00:00Z",
  end_date: null,
  target_cycles: null,
  status: "active",
};

const SESSION = {
  id: "s1",
  user_id: "u1",
  program_id: "p1",
  cycle_number: 1,
  slot_order: 1,
  slot_label_snap: "Day 1 — Pull",
  date: new Date().toISOString(),
  bodyweight_kg: 75,
  note: "",
  status: "done",
  finished_at: null,
};

const EXERCISES = Array.from({ length: 12 }, (_, i) => ({
  id: `e${i + 1}`,
  user_id: "u1",
  name: `Lift ${i + 1}`,
  category: i % 2 ? "push" : "pull",
  measure: "reps",
  bodyweight_factor: 1,
  target_low: null,
  target_high: null,
  increment_kg: 2.5,
  rest_target_seconds: 90,
  archived: false,
  created_at: "2026-01-01T00:00:00Z",
}));

const SETS = EXERCISES.map((e, i) => ({
  id: `x${i + 1}`,
  user_id: "u1",
  session_id: "s1",
  exercise_id: e.id,
  order: i + 1,
  reps: 5 + i,
  seconds: null,
  added_kg: 10,
  rpe: null,
  is_warmup: false,
  note: "",
}));

const SETTINGS = { user_id: "u1", unit: "kg", last_backup_at: null, backup_nag_days: 14 };

/* ----------------------------------------------------- enough of PostgREST */

/**
 * The filters matter. A stub that ignores `id=eq.x` and hands back the whole
 * table makes a read that fans out per exercise look like one that does not,
 * which is the exact thing this script exists to catch.
 */
function matches(row, q) {
  for (const [key, raw] of q.entries()) {
    if (!(key in row)) continue;
    const [op, ...rest] = raw.split(".");
    const arg = rest.join(".");
    const value = String(row[key]);
    if (op === "eq" && value !== arg) return false;
    if (op === "neq" && value === arg) return false;
    if (op === "in") {
      const list = arg.replace(/^\(|\)$/g, "").split(",").map((v) => v.replace(/"/g, ""));
      if (!list.includes(value)) return false;
    }
  }
  return true;
}

function answer(url) {
  const table = url.pathname.split("/rest/v1/")[1];
  const q = url.searchParams;
  const select = q.get("select") ?? "*";

  let rows;
  if (table === "programs") rows = [PROGRAM];
  else if (table === "exercises") rows = EXERCISES;
  else if (table === "settings") rows = [SETTINGS];
  else if (table === "sessions") {
    rows = [
      select.includes("programs") ? { ...SESSION, programs: { name: PROGRAM.name } } : SESSION,
    ];
  } else if (table === "sets") {
    rows = SETS.map((s) => (select.includes("sessions") ? { ...s, sessions: SESSION } : s));
  } else rows = [];

  return rows.filter((r) => matches(r, q));
}

/* ------------------------------------------------------------- the driving */

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox"],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2 });

  let log = [];
  const CORS = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS,HEAD",
    "access-control-allow-headers": "*",
    "access-control-expose-headers": "content-range",
  };

  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (!u.hostname.endsWith("supabase.co")) return req.continue();

    // A preflight is transport, not a query, so it is answered, not counted.
    if (req.method() === "OPTIONS") return req.respond({ status: 204, headers: CORS, body: "" });

    if (!u.pathname.startsWith("/rest/v1/")) {
      return req.respond({
        status: 200,
        headers: CORS,
        contentType: "application/json",
        body: "{}",
      });
    }

    log.push(`${req.method()} ${u.pathname.replace("/rest/v1/", "")}`);
    const rows = req.method() === "GET" ? answer(u) : [{ id: "new" }];
    // maybeSingle() and single() ask for one object. Handing them an array
    // makes the read throw, which cuts a fan-out short and flatters it.
    const single = (req.headers()["accept"] ?? "").includes("pgrst.object");
    if (single && rows.length === 0) {
      return req.respond({
        status: 406,
        headers: CORS,
        contentType: "application/json",
        body: "null",
      });
    }
    return req.respond({
      status: 200,
      contentType: single ? "application/vnd.pgrst.object+json" : "application/json",
      headers: { ...CORS, "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
      body: JSON.stringify(single ? rows[0] : rows),
    });
  });

  await page.evaluateOnNewDocument((ref) => {
    localStorage.setItem(
      `sb-${ref}-auth-token`,
      JSON.stringify({
        access_token: "fake",
        refresh_token: "fake",
        token_type: "bearer",
        expires_in: 999999,
        expires_at: Math.floor(Date.now() / 1000) + 999999,
        user: {
          id: "u1",
          email: "verify@localhost",
          aud: "authenticated",
          role: "authenticated",
          app_metadata: {},
          user_metadata: {},
          created_at: "2026-01-01T00:00:00Z",
        },
      }),
    );
  }, REF);

  const settle = () => new Promise((r) => setTimeout(r, 2500));

  /* 1. Today, with a session already open, which is the log screen. */
  await page.goto(BASE + "/", { waitUntil: "networkidle2" });
  await settle();
  within("open the log screen", log.length);

  const STEPPER = 'button[aria-label="Increase Bodyweight"]';
  const value = () =>
    page.$eval(STEPPER, (b) => Number(b.parentElement.querySelector("input").value));

  if (!(await page.$(STEPPER))) {
    fail("the log screen did not render, so nothing below could be measured");
  } else {
    /* 2. One tap. The commonest thing anyone does in here. */
    log = [];
    await page.evaluate((s) => document.querySelector(s).click(), STEPPER);
    await settle();
    within("one tap on + bodyweight", log.length);

    /* 3. Five taps in a burst, the way a weight is really dialled in. React
          batches them into one render, so this also checks that every tap
          counted rather than the whole burst collapsing into one step. */
    const before = await value();
    log = [];
    await page.evaluate((s) => {
      const b = document.querySelector(s);
      for (let i = 0; i < 5; i++) b.click();
    }, STEPPER);
    await settle();
    within("five fast taps", log.length);

    const after = await value();
    const moved = Math.round((after - before) * 10) / 10;
    if (moved === 0.5) pass(`five taps moved the weight 0.5 kg: ${before} to ${after}`);
    else fail(`five taps moved the weight ${moved} kg, want 0.5 (${before} to ${after})`);
  }

  /* 4. The report, which scores every lift the program ever trained. */
  log = [];
  await page.goto(BASE + "/report", { waitUntil: "networkidle2" });
  await settle();
  within("open the report", log.length);

  if (await page.evaluate(() => document.body.innerText.includes("Block A"))) {
    pass("the report drew");
  } else {
    fail("the report did not draw");
  }
} finally {
  await browser.close();
}

process.exit(bad ? 1 : 0);
