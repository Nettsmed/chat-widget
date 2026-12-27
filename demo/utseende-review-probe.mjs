// Browser probe for two faults the review of 0.32.0 found: the recording's controls on a phone on its side, and a
// pressed button that has a transform of its own. Run: node demo/utseende-review-probe.mjs. Exits 1 when a line fails.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1", port: 0 } });
await server.listen();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
let feil = 0;
const krev = (navn, ok, verdi) => {
  if (!ok) feil += 1;
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn} ${JSON.stringify(verdi)}\n`);
};
const side = await browser.newPage({ viewport: { width: 667, height: 300 }, hasTouch: true, isMobile: true });
await side.goto(`${server.resolvedUrls.local[0]}?utseende=1&mobil=960`, { waitUntil: "networkidle" });
await side.locator(".demo-bolge").tap();
await side.waitForTimeout(500);
// The keyboard's own mark: a headless browser has no keyboard.
await side.evaluate(() => document.querySelector(".cw-bar-sheet").setAttribute("data-lav", "true"));
const stopp = await side.locator(".demo-opptak button").boundingBox();
const ord = await side.locator(".cw-bar-over").boundingBox();
krev("on its side: Stop is on the screen, and the words have room", stopp.x >= 0 && stopp.x + stopp.width <= 667
  && ord.width > 100, { stopp, ord });

const midt = await side.evaluate(async () => {
  const knapp = document.createElement("button");
  knapp.className = "cw-bar-jump";
  document.querySelector(".cw-bar-sheet-body").append(knapp);
  const x = () => { const r = knapp.getBoundingClientRect(); return r.x + r.width / 2; };
  const for_ = x();
  knapp.setAttribute("data-trykt", "");
  await new Promise((f) => { setTimeout(f, 150); });
  return [for_, x(), getComputedStyle(knapp).scale];
});
krev("a pressed «Nytt svar» shrinks where it stands", Math.abs(midt[0] - midt[1]) < 1 && midt[2] === "0.88", midt);
await side.emulateMedia({ reducedMotion: "reduce" });
const rolig = await side.evaluate(() => {
  const s = getComputedStyle(document.querySelector(".cw-bar-jump"));
  return [s.scale, s.transitionDuration];
});
krev("with reduced motion a pressed button is still", rolig[0] === "none" && rolig[1] === "0s", rolig);
await browser.close();
await server.close();
process.exit(feil ? 1 : 0);
