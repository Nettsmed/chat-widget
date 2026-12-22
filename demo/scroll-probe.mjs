// Browser probe for the page lock behind the sheet (bar/useSideLas.ts): jsdom has no layout, so a unit test cannot see
// the page jump. Run: node demo/scroll-probe.mjs. Exits 1 when the page moved.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/** The page shapes an app can have, and the element that scrolls in each. */
const SIDER = {
  "body with overflow-x hidden": { css: "html,body{height:100%} body{overflow-x:hidden}" },
  "plain page": { css: "" },
  "html with overflow-y scroll": { css: "html{overflow-y:scroll}" },
  "smooth scrolling": { css: "html{scroll-behavior:smooth}" },
  "html and body with overflow-x hidden": { css: "html,body{overflow-x:hidden}" },
  // The scrim over it is what stops the wheel; the lock must not touch it.
  "inner scroller": { css: "html,body{height:100%;overflow:hidden} #rull{height:100%;overflow:auto}", indre: true },
};

const falskTastatur = () => {
  const vv = Object.assign(new EventTarget(), { width: innerWidth, height: innerHeight, offsetLeft: 0, offsetTop: 0,
    scale: 1 });
  Object.defineProperty(window, "visualViewport", { value: vv });
  window.tastatur = (h) => { vv.height = innerHeight - h; vv.dispatchEvent(new Event("resize")); };
};

async function prov(browser, base, { css, indre }, tastatur) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.addInitScript(falskTastatur);
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate((stil) => {
    document.head.appendChild(document.createElement("style")).textContent = stil;
    const rull = document.body.appendChild(document.createElement("div"));
    rull.id = "rull";
    rull.innerHTML = '<div style="height:4000px"></div>';
  }, css);
  const hent = () => page.evaluate((i) => Math.round(i ? document.querySelector("#rull").scrollTop : scrollY), indre);
  await page.evaluate((i) => (i ? document.querySelector("#rull") : window)
    .scrollTo({ top: 1500, behavior: "instant" }), indre);
  const start = await hent();
  // The app's own inline style must survive. This one changes nothing in how the page scrolls.
  await page.evaluate(() => { document.body.style.overflowY = "visible"; });
  await page.evaluate(() => document.querySelector(".cw-bar-pill").click());
  await page.waitForTimeout(400);
  if (tastatur) await page.evaluate(() => window.tastatur(336));
  await page.mouse.move(195, 4);
  await page.mouse.wheel(0, 300);
  // iOS shifts the page itself for the keyboard, locked or not.
  if (tastatur) await page.evaluate(() => window.scrollBy({ top: 475, behavior: "instant" }));
  await page.waitForTimeout(200);
  const apen = await hent();
  if (tastatur) await page.evaluate(() => window.tastatur(0));
  await page.locator(".cw-bar-sheet-head [aria-label='Lukk']").tap();
  await page.waitForTimeout(200);
  const stil = await page.evaluate(() => document.documentElement.style.cssText + document.body.style.cssText);
  const etter = await hent();
  await page.close();
  return { start, apen, etter, stil };
}

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
let feil = 0;
for (const [navn, side] of Object.entries(SIDER)) {
  for (const tastatur of [false, true]) {
    const r = await prov(browser, server.resolvedUrls.local[0], side, tastatur);
    const ok = r.start === 1500 && r.apen === 1500 && r.etter === 1500 && r.stil === "overflow-y: visible;";
    if (!ok) feil += 1;
    process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn}${tastatur ? " + keyboard" : ""} ${JSON.stringify(r)}\n`);
  }
}
await browser.close();
await server.close();
process.exitCode = feil ? 1 : 0;
