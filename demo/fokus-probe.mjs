// Browser probe: Tab and Shift+Tab stay inside the open sheet in every state, and the suggestions hide only under a
// keyboard. Run: node demo/fokus-probe.mjs. Exits 1 when a line fails.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
let feil = 0;
const krev = (navn, ok, verdi) => {
  if (!ok) feil += 1;
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn} ${JSON.stringify(verdi)}\n`);
};
const FALSK = () => {
  const vv = Object.assign(new EventTarget(), { height: innerHeight, offsetTop: 0, scale: 1 });
  Object.defineProperty(window, "visualViewport", { value: vv });
  window.tastatur = (h) => { vv.height = innerHeight - h; vv.dispatchEvent(new Event("resize")); };
};
const inne = () => !!document.activeElement?.closest(".cw-bar-sheet");

for (const [w, h, kb, query] of [
  [740, 360, 200, "?mobil=960"], [740, 360, 0, "?mobil=960"], [320, 568, 300, ""], [320, 568, 0, ""], [390, 844, 336, ""],
]) {
  for (const antall of [0, 3, 9, 14]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true });
    await page.addInitScript(FALSK);
    await page.goto(`${base}${query}${query ? "&" : "?"}forslag=${antall}`, { waitUntil: "networkidle" });
    await page.locator(".cw-bar-pill").count() && await page.locator(".cw-bar-pill").tap();
    await page.waitForTimeout(400);
    await page.locator(".cw-bar-field").focus();
    if (kb) await page.evaluate((k) => window.tastatur(k), kb);
    await page.waitForTimeout(300);
    const start = await page.evaluate(() => {
      const s = document.querySelector(".cw-bar-start");
      return s ? { vis: getComputedStyle(s).visibility, scroll: s.scrollHeight > s.clientHeight + 1 } : null;
    });
    const navn = `${w}x${h} kb ${kb} forslag ${antall}`;
    if (!kb && start) krev(`${navn}: not hidden without a keyboard`, start.vis === "visible", start);
    let ok = true;
    const spor = [];
    for (const taster of ["Tab", "Shift+Tab"]) {
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press(taster);
        const i2 = await page.evaluate(inne);
        spor.push(i2);
        if (!i2) ok = false;
      }
    }
    await page.locator(".cw-bar-field").focus();
    await page.keyboard.press("Shift+Tab");
    ok = ok && (await page.evaluate(inne));
    krev(`${navn}: Tab and Shift+Tab stay in the sheet`, ok, start);
    await page.close();
  }
}
// The field has no ring of its own: the composer draws it, 2px and solid, in the bar and in the phone's sheet.
for (const [navn, w, h] of [["bar", 1280, 800], ["sheet", 390, 844]]) {
  for (const colorScheme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, colorScheme });
    await page.goto(base, { waitUntil: "networkidle" });
    if (await page.locator(".cw-bar-pill").count()) await page.locator(".cw-bar-pill").click();
    const ring = () => page.evaluate(() => {
      const s = getComputedStyle(document.querySelector(".cw-bar-composer"));
      return { stil: s.outlineStyle, bredde: s.outlineWidth };
    });
    await page.locator(".cw-bar-field").focus();
    const paa = await ring();
    krev(`${navn} ${colorScheme}: the field with the focus has a 2px ring`, paa.stil === "solid" && paa.bredde === "2px", paa);
    await page.locator(".cw-bar-field").blur();
    const av = await ring();
    krev(`${navn} ${colorScheme}: no ring without the focus`, av.stil === "none", av);
    await page.close();
  }
}
await browser.close();
await server.close();
process.exit(feil ? 1 : 0);
