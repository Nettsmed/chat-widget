// Browser probe for taps in the sheet (bar/useSideLas.ts), with real touches: the sheet focuses a field itself, and
// that must cost neither the caret nor a click. Run: node demo/trykk-probe.mjs. Exits 1 when a line fails.
// Chromium does not scroll the page to a field as iOS does; that needs a phone.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const cdp = await page.context().newCDPSession(page);
let feil = 0;
const krev = (navn, ok, verdi) => {
  if (!ok) feil += 1;
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn} ${JSON.stringify(verdi)}\n`);
};
const vent = (ms) => page.waitForTimeout(ms);
const beror = async (punkter) => {
  const send = (type, p) => cdp.send("Input.dispatchTouchEvent",
    { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  await send("touchStart", punkter[0]);
  for (const p of punkter.slice(1)) {
    await send("touchMove", p);
    await vent(16);
  }
  await send("touchEnd");
  await vent(400);
};
const ned = ([x, y], px) => Array.from({ length: 11 }, (_, i) => [x, y + (px * i) / 10]);
const midt = async (velger) => {
  const b = await page.locator(velger).first().boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const tilstand = () => page.evaluate(() => ({ fokus: document.activeElement.className, y: Math.round(scrollY),
  ark: !!document.querySelector(".cw-bar-sheet"), caret: document.querySelector(".cw-bar-field")?.selectionStart }));
const slippFokus = () => page.evaluate(() => document.querySelector(".cw-bar-sheet").focus({ preventScroll: true }));

await page.goto(`${server.resolvedUrls.local[0]}?mobil=960`, { waitUntil: "networkidle" });
await page.evaluate(() => {
  // Text that reflows, so that a turned page has another place for the same line.
  const tekst = "En linje som brytes ulikt i bredden og i høyden. ".repeat(6);
  for (let i = 0; i < 60; i += 1) document.body.appendChild(document.createElement("p")).textContent = tekst;
  scrollTo(0, 3000);
});
await page.locator(".cw-bar-pill").tap();
await vent(500);

await slippFokus();
await beror([await midt(".cw-bar-field")]);
let t = await tilstand();
krev("a tap focuses the field, the page stands", t.fokus === "cw-bar-field" && t.y === 3000, t);

await page.locator(".cw-bar-field").fill("en to tre fire fem seks");
const b = await page.locator(".cw-bar-field").boundingBox();
const careter = [];
for (const x of [4, 60, 120]) {
  await beror([[b.x + x, b.y + b.height / 2]]);
  await vent(400); // not a double tap
  careter.push((await tilstand()).caret);
}
krev("a tap in the focused field places the caret", careter[0] < careter[1] && careter[1] < careter[2], careter);

await page.locator(".cw-bar-field").fill("");
await page.evaluate(() => {
  window.klikk = {};
  document.addEventListener("click", (e) => {
    const k = e.target.closest("button")?.className ?? "annet";
    window.klikk[k] = (window.klikk[k] ?? 0) + 1;
  }, true);
});
await slippFokus();
await beror([await midt(".cw-bar-start button")]);
await beror([await midt(".cw-bar-tool-slot button")]);
await vent(1200);
await beror([await midt(".cw-bar-send")]);
const klikk = await page.evaluate(() => window.klikk);
krev("chip, mic and send get one click each", Object.values(klikk).join() === "1,1,1", klikk);

await slippFokus();
await beror(ned(await midt(".cw-bar-field"), 60));
t = await tilstand();
krev("a drag on the field is the browser's: no focus, the sheet stays", t.ark && t.fokus === "cw-bar-sheet", t);

await page.locator(".cw-bar-field").fill("et utkast");
await page.locator(".cw-bar-sheet-head [aria-label='Lukk']").tap();
await vent(400);
await page.locator(".cw-bar-pill").tap();
await vent(500);
const fraPille = (await tilstand()).caret;
await slippFokus();
await page.evaluate(() => document.querySelector(".cw-bar-field").setSelectionRange(0, 0));
await beror([await midt(".cw-bar-field")]);
t = await tilstand();
const utkast = [fraPille, t.caret];
krev("a kept draft goes on at its end, and then where the user puts the caret", utkast.join() === "9,0", utkast);
await slippFokus();

await page.setViewportSize({ width: 844, height: 390 });
await vent(400);
await beror([await midt(".cw-bar-sheet-head b")]);
const snudd = await page.evaluate(() => Math.round(scrollY));
await page.evaluate(() => scrollBy({ top: 200, behavior: "instant" }));
await vent(100);
t = await tilstand();
krev("turned: holds the place the page has there", t.y === snudd && snudd > 0 && snudd !== 3000, { snudd, ...t });

await browser.close();
await server.close();
process.exitCode = feil ? 1 : 0;
