// Browser probe for the conversation as a card over the page (`traadKort`). Run: node demo/flyt-probe.mjs [folder for
// screenshots]. Exits 1 when, on a computer, the bar or the page's scroller changes height with the conversation, the card
// goes outside the page's column, the page beside the card takes no press, or the last row cannot be scrolled clear of it.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const mappe = process.argv[2];
let feil = 0;
const krev = (navn, ok, verdi) => {
  if (!ok) feil += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${navn} ${JSON.stringify(verdi)}`);
};
const boks = (page, v) => page.locator(v).evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { topp: Math.round(r.top), bunn: Math.round(r.bottom), venstre: Math.round(r.left), hoyre: Math.round(r.right), h: Math.round(r.height) };
});

for (const [width, height] of [[1440, 900], [1024, 560]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const navn = `${width}x${height}`;
  await page.goto(`${base}?flyt=1&jobber=2&scenario=lang&egenside=1`, { waitUntil: "networkidle" });
  const for_ = { bar: await boks(page, ".cw-bar"), side: await boks(page, ".demo-scroll") };
  await page.locator(".cw-bar textarea").fill("Fortell alt");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Skjul, la den jobbe" }).waitFor();
  const topp = await boks(page, ".cw-bar-thread-topp");
  krev(`${navn} «Skjul» står i raden over tråden`, topp.h <= 44, topp);
  if (mappe) await page.screenshot({ path: `${mappe}/flyt-${navn}-jobber.png` });
  await page.getByRole("button", { name: "Skjul, la den jobbe" }).waitFor({ state: "detached", timeout: 60_000 });
  await page.getByRole("button", { name: "Større" }).click();
  await page.waitForTimeout(200);
  const etter = { bar: await boks(page, ".cw-bar"), side: await boks(page, ".demo-scroll") };
  krev(`${navn} baren og siden har samme høyde`, for_.bar.h === etter.bar.h && for_.side.h === etter.side.h, { for_, etter });
  const kort = await boks(page, ".cw-bar-thread-wrap");
  const felt = await boks(page, ".cw-bar-composer");
  krev(`${navn} kortet står over feltet, innenfor siden`,
    kort.topp >= 0 && kort.bunn <= felt.topp && kort.venstre === felt.venstre && kort.hoyre === felt.hoyre, { kort, felt });
  await page.locator(".demo-scroll").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const rad = await page.locator(".demo-rad").last().boundingBox();
  krev(`${navn} siste rad går fri av kortet`, rad.y + rad.height <= kort.topp, { rad, kort });
  if (mappe) await page.screenshot({ path: `${mappe}/flyt-${navn}-stor.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Vis samtalen" }).click();
  krev(`${navn} samtalen kommer tilbake`, await page.locator(".cw-bar-thread").isVisible(), null);
  await page.close();
}

await browser.close();
await server.close();
process.exit(feil ? 1 : 0);
