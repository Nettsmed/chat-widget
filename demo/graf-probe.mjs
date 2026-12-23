// Browser probe for the chart in an answer (docs/graf.md). Run: node demo/graf-probe.mjs. Exits 1 when
// - a chart, its text or its table makes the thread scroll sideways or is cut at the edge,
// - the pointer, a finger or the arrow keys do not move the reading, or the page scrolls when a key moves it,
// - a missing value is drawn as a point.
// `BILDER=<folder>` also saves a picture of each size, light and dark.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch();
let feil = 0;
let sjekker = 0;
const sjekk = (navn, ok, fikk) => {
  sjekker += 1;
  if (ok) return;
  feil += 1;
  console.log(`FAIL ${navn}: ${JSON.stringify(fikk)}`);
};
const MORK = `:root { color-scheme: dark; --primary: #5fc296; --primary-strong: #7fd3ae; --primary-soft: #1d3329; --ink: #f1efe9;
  --ink-muted: #a9a49a; --line: #3a3833; --surface: #1d1c1a; --surface-sunk: #282723; --page: #141311; --selected: #34322c; }`;

try {
  await Promise.all([[1280, 1400, false], [390, 844, true], [320, 568, true]].map(async ([bredde, hoyde, touch]) => {
    for (const tema of ["lys", "mork"]) {
      const page = await browser.newPage({ viewport: { width: bredde, height: hoyde }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
      const konsoll = [];
      page.on("pageerror", (e) => konsoll.push(e.message));
      page.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) konsoll.push(m.text()); });
      await page.goto(`${server.resolvedUrls.local[0]}?scenario=graf`, { waitUntil: "networkidle" });
      if (tema === "mork") await page.addStyleTag({ content: MORK });
      const pille = page.locator(".cw-bar-pill");
      if (await pille.isVisible()) await pille.click();
      await page.locator(".cw-bar-field").fill("Vis omsetningen siste 6 måneder som graf");
      await page.keyboard.press("Enter");
      await page.locator('.cw-bar-message[data-tilstand="ferdig"]').waitFor();
      const navn = `${bredde} ${tema}`;
      sjekk(`${navn} three charts`, (await page.locator(".cw-graf").count()) === 3, await page.locator(".cw-graf").count());
      const forste = page.locator(".cw-graf").first();
      const lest = () => forste.locator(".cw-graf-avlest").innerText();
      sjekk(`${navn} starts at the last point`, /desember 2026/.test(await lest()), await lest());
      sjekk(`${navn} the gap has no point`, (await forste.locator(".cw-graf-prikk").count()) === 5, await forste.locator(".cw-graf-prikk").count());

      const flate = forste.locator(".cw-graf-flate");
      await flate.scrollIntoViewIfNeeded();
      const b = await flate.boundingBox();
      if (touch) await page.touchscreen.tap(b.x + 50, b.y + 60);
      else await page.mouse.move(b.x + 50, b.y + 60);
      sjekk(`${navn} the pointer moves the reading`, /juli 2026/.test(await lest()), await lest());
      if (!touch) await page.mouse.move(2, 2);
      await flate.focus();
      await page.keyboard.press("Home");
      const for_ = await page.locator(".cw-bar-thread").evaluate((e) => e.scrollTop);
      for (let i = 0; i < 3; i += 1) await page.keyboard.press("ArrowRight");
      sjekk(`${navn} the keys reach the gap`, /oktober 2026/.test(await lest()) && /Ingen tall/.test(await lest()), await lest());
      sjekk(`${navn} the keys do not scroll`, for_ === (await page.locator(".cw-bar-thread").evaluate((e) => e.scrollTop)), for_);
      sjekk(`${navn} the value is spoken`, /oktober 2026: Ingen tall/.test(await flate.getAttribute("aria-valuetext")), await flate.getAttribute("aria-valuetext"));
      await page.keyboard.press("End");

      const mal = () => page.evaluate(() => {
        const traad = document.querySelector(".cw-bar-thread");
        const ute = [...document.querySelectorAll(".cw-graf *")].filter((e) => !e.closest(".cw-graf-skjult, table") && e.getBoundingClientRect().width > 0)
          .filter((e) => { const g = e.closest(".cw-graf").getBoundingClientRect(); const r = e.getBoundingClientRect(); return r.left < g.left - 1 || r.right > g.right + 1; });
        const overlapp = [...document.querySelectorAll(".cw-graf svg")].flatMap((svg) => {
          const t = [...svg.querySelectorAll(".cw-graf-tall")].map((e) => e.getBoundingClientRect());
          return t.flatMap((a, i) => t.slice(i + 1).filter((c) => a.left < c.right && a.right > c.left && a.top + 2 < c.bottom && a.bottom - 2 > c.top));
        });
        return { sidelengs: traad.scrollWidth - traad.clientWidth, ute: ute.map((e) => e.className.baseVal ?? e.className), overlapp: overlapp.length };
      });
      let m = await mal();
      sjekk(`${navn} nothing is cut or overlaps`, m.sidelengs <= 0 && !m.ute.length && !m.overlapp, m);
      if (process.env.BILDER) for (let i = 0; i < 3; i += 1) await page.locator(".cw-graf").nth(i).screenshot({ path: `${process.env.BILDER}/graf-${i + 1}-${bredde}-${tema}.png` });
      if (process.env.BILDER) { await forste.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.BILDER}/bar-${bredde}-${tema}.png` }); }
      await forste.locator("summary").click();
      sjekk(`${navn} the table has every point`, (await forste.locator("tbody tr").count()) === 6, await forste.locator("tbody tr").count());
      m = await mal();
      sjekk(`${navn} the table does not widen the thread`, m.sidelengs <= 0, m);
      sjekk(`${navn} no errors`, konsoll.length === 0, konsoll);
      await page.close();
    }
  }));
} finally {
  await browser.close();
  await server.close();
}
console.log(feil ? `${feil} of ${sjekker} checks failed` : `ok: ${sjekker} checks`);
process.exit(feil ? 1 : 0);
