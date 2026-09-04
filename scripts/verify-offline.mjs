// Sprint 0 verification, narrowed by SUPABASE.md section 11. The app is no
// longer usable offline: the data lives in Supabase and every read is a network
// call. What still has to hold is that the SHELL renders from the service
// worker cache and says plainly that there is no connection, rather than
// showing a blank page or a skeleton for ever.
// Loads the built app in Chrome, waits for the service worker, cuts the
// network, then reloads and checks the shell still renders.
// Run with the production server up: node scripts/verify-offline.mjs
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE ?? "http://localhost:3000";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ROUTES = ["/", "/history", "/report", "/exercises", "/programs", "/settings", "/kit"];

const fail = (msg) => {
  console.error("FAIL " + msg);
  process.exitCode = 1;
};
const pass = (msg) => console.log("pass " + msg);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox"],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2 });

  // 1. Online load, every route, so the worker fills its cache.
  for (const route of ROUTES) {
    const res = await page.goto(BASE + route, { waitUntil: "networkidle0" });
    if (res.status() !== 200) fail(`${route} returned ${res.status()}`);
  }
  pass(`all ${ROUTES.length} routes load online`);

  // 2. The worker must be registered and controlling the page.
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  const active = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active);
  });
  if (active) pass("service worker is active");
  else fail("service worker never activated");

  await page.evaluate(() => new Promise((r) => setTimeout(r, 1500)));

  // 3. Cut the network at the browser level, the same as aeroplane mode.
  const cdp = await page.createCDPSession();
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  // emulateNetworkConditions cuts the traffic, but it does not flip
  // navigator.onLine and it does not fire the `offline` event. A real phone
  // losing signal does both, and that pair is what the banner listens to, so
  // without this the check below was asserting a state the harness never
  // created. Installed on new documents, so every reload below opens the way
  // the app opens in aeroplane mode.
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(Navigator.prototype, "onLine", {
      configurable: true,
      get: () => false,
    });
  });
  pass("network switched off");

  // 4. Reload each route offline and confirm real content renders.
  for (const route of ROUTES) {
    try {
      await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
      const text = await page.evaluate(() => document.body.innerText);
      const nav = await page.evaluate(
        () => document.querySelectorAll('nav[aria-label="Main"] a').length,
      );
      if (!text.includes("Arian")) fail(`${route} offline: app bar missing`);
      else if (nav !== 5) fail(`${route} offline: expected 5 tabs, got ${nav}`);
      else pass(`${route} shell renders offline`);
    } catch (err) {
      fail(`${route} offline: ${err.message}`);
    }
  }

  // 5. The offline state has to be said out loud. A cached shell over a
  //    database it cannot reach is the one failure that looks like success.
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  // The banner is React's to draw, and domcontentloaded is well before React
  // has run. Reading straight after the navigation measured an empty document,
  // not a missing banner.
  await page.evaluate(() => new Promise((r) => setTimeout(r, 2000)));
  const banner = await page.evaluate(
    () => document.querySelector("[data-network-banner]")?.innerText ?? "",
  );
  if (/no connection|could not reach/i.test(banner)) pass("offline banner is shown");
  else fail(`no offline banner, got ${JSON.stringify(banner)}`);

  await page.screenshot({ path: "scripts/offline-today.png" });
  pass("screenshot written to scripts/offline-today.png");
} finally {
  await browser.close();
}
