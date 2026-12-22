// Browser probe for the bar at the widths it must hold. Run: node demo/bredde-probe.mjs [folder for screenshots].
// Exits 1 when the sheet, its ✕ or the field is outside the screen, a text control is under 16px, or the field's
// text breaks over two lines or is cut without an ellipsis. Each size is also tried with a text that is too long.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/** [width, height, touch, sheet expected, query]. `?mobil=960` gives the sheet where the demo gives the desktop bar. */
const STORRELSER = [
  [320, 568, true, true, ""], [375, 667, true, true, ""], [390, 844, true, true, ""], [430, 932, true, true, ""],
  [768, 1024, true, false, ""], [768, 1024, true, true, "?mobil=960"],
  [844, 390, true, false, ""], [844, 390, true, true, "?mobil=960"],
  [1280, 800, false, false, ""], [1920, 1080, false, false, ""],
];

const mal = (ventetArk) => {
  const boks = (velger) => {
    const el = document.querySelector(velger);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.right, r.bottom].map(Math.round);
  };
  const inne = (b) => b && b[0] >= 0 && b[1] >= 0 && b[2] <= innerWidth && b[3] <= innerHeight;
  const ark = document.querySelector(".cw-bar-sheet");
  const felt = document.querySelector(".cw-bar-field");
  const tekst = document.querySelector(".cw-bar-placeholder");
  const linje = document.createRange();
  linje.selectNodeContents(tekst);
  const synlig = Math.round(tekst.clientWidth);
  const trenger = Math.round(linje.getBoundingClientRect().width);
  const kontroller = [...document.querySelectorAll(".cw-bar textarea, .cw-bar input, .cw-bar select")];
  const krav = {
    felt: inne(boks(".cw-bar-field")),
    riktigFlate: !!ark === ventetArk,
    ark: !ark || inne(boks(".cw-bar-sheet")),
    lukk: !ark || inne(boks(".cw-bar-sheet-head [aria-label='Lukk']")),
    px16: kontroller.every((k) => parseFloat(getComputedStyle(k).fontSize) >= 16),
    enLinje: linje.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(tekst).fontSize),
    kutt: trenger <= synlig || getComputedStyle(tekst).textOverflow === "ellipsis",
    feltbredde: felt.scrollWidth <= felt.clientWidth,
    sideveis: document.documentElement.scrollWidth <= innerWidth,
  };
  return { ark: boks(".cw-bar-sheet"), lukk: boks(".cw-bar-sheet-head [aria-label='Lukk']"),
    plassholder: `${trenger}/${synlig}`, brudd: Object.keys(krav).filter((k) => !krav[k]) };
};

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const mappe = process.argv[2];
let feil = 0;
for (const [width, height, touch, ventetArk, sporring] of STORRELSER) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  await page.goto(server.resolvedUrls.local[0] + sporring, { waitUntil: "networkidle" });
  if (await page.locator(".cw-bar-pill").count()) await page.locator(".cw-bar-pill").tap();
  await page.waitForTimeout(500);
  const { brudd, ...r } = await page.evaluate(mal, ventetArk);
  await page.evaluate((lang) => {
    document.querySelector(".cw-bar-field").placeholder = lang;
    document.querySelector(".cw-bar-placeholder").textContent = lang;
  }, "En altfor lang tekst til feltet ".repeat(12));
  brudd.push(...(await page.evaluate(mal, ventetArk)).brudd.map((k) => `lang tekst: ${k}`));
  if (brudd.length) feil += 1;
  const navn = `${width}x${height}${sporring}`;
  process.stdout.write(`${brudd.length ? "FAIL" : "ok  "} ${navn} ${JSON.stringify(r)} ${brudd.join(" ")}\n`);
  if (mappe) await page.screenshot({ path: `${mappe}/bredde-${width}x${height}${sporring ? "-ark" : ""}.png` });
  await page.close();
}
await browser.close();
await server.close();
process.exitCode = feil ? 1 : 0;
