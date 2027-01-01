// Browser probe for the field's scrollbar (bar/bar.css): it is never drawn, also with classic scrollbars, as on a Mac with
// a mouse, at any zoom. A text that does not fit still scrolls with the wheel, and one that fits does not.
// Run: node demo/felt-probe.mjs. Exits 1 when a scrollbar is drawn, or when a long text cannot be scrolled.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const ZOOM = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const TEKSTER = [["empty", "", false], ["one line", "Hei", false], ["three lines", "a\nb\nc", false],
  ["twenty lines", Array(20).fill("a").join("\n"), true]];

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
let feil = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(server.resolvedUrls.local[0], { waitUntil: "networkidle" });
  const felt = page.locator(".cw-bar-field").first();
  for (const zoom of ZOOM) {
    await page.evaluate((z) => { document.documentElement.style.zoom = z; }, zoom);
    for (const [navn, tekst, skalRulle] of TEKSTER) {
      await felt.fill("x");
      await felt.fill(tekst);
      await page.waitForTimeout(50);
      const bredde = await felt.evaluate((el) => el.offsetWidth - el.clientWidth);
      await felt.evaluate((el) => { el.scrollTop = 0; });
      await felt.hover();
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(100);
      const rullet = await felt.evaluate((el) => el.scrollTop);
      if (bredde === 0 && rullet > 2 === skalRulle) continue;
      feil += 1;
      console.log(`FAIL zoom ${zoom}, ${navn}: scrollbar ${bredde}px, scrolled ${rullet}px`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(feil ? `${feil} failures` : `ok: ${ZOOM.length * TEKSTER.length} checks`);
process.exit(feil ? 1 : 0);
