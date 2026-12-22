// The same page in Playwright's WebKit on Linux: a quick second engine, not an iPhone. It has no software keyboard,
// no focus zoom and no real drag, so demo/ios/safari.mjs is the proof for those. Needs `npx playwright install webkit`.
import { mkdir } from "node:fs/promises";
import { devices, webkit } from "playwright";
import { lagRapport, maal, serverDemo } from "./side.mjs";

const UT = process.env.UT ?? "ios-webkit";
const RULL = 700;
const { sjekk, feilet } = lagRapport();

async function kjor(page, base) {
  await page.goto(`${base}?scenario=lang`);
  await page.locator(".cw-bar-pill").waitFor();
  await page.evaluate((y) => scrollTo(0, y), RULL);
  await page.locator(".cw-bar-pill").tap();
  await page.locator(".cw-bar-field").waitFor();
  await page.waitForTimeout(500); // the sheet has slid in
  const apen = await page.evaluate(maal);
  sjekk("the pill tap focuses the field", apen.fokus, apen.fokus);
  sjekk("the field is at least 16px, or iOS zooms", parseFloat(apen.skrift) >= 16, apen.skrift);
  await page.locator(".cw-bar-field").fill("Hva er neste steg");
  await page.keyboard.press("Enter");
  await page.locator('.cw-bar-message[data-tilstand="ferdig"]').waitFor({ timeout: 30_000 });
  const svart = await page.evaluate(maal);
  await page.screenshot({ path: `${UT}/answer.png` });
  sjekk("the head is in view", svart.hode.top >= 0 && svart.lukk.right <= svart.vv.width, svart.hode);
  sjekk("the last message ends above the field", svart.melding.bottom <= svart.fot.top + 1, svart.melding);
  sjekk("the field is in view", svart.felt.bottom <= svart.vv.height, svart.felt);
  await page.locator(".cw-bar-sheet-head [aria-label='Lukk']").tap();
  await page.locator(".cw-bar-pill").waitFor();
  await page.screenshot({ path: `${UT}/closed.png` });
  const lukket = await page.evaluate(maal);
  sjekk("the page kept its place", lukket.scrollY === RULL, lukket.scrollY);
}

await mkdir(UT, { recursive: true });
const demo = await serverDemo(5184);
const browser = await webkit.launch();
try {
  await kjor(await browser.newPage(devices["iPhone 15"]), demo.url);
} finally {
  await browser.close();
  await demo.lukk();
}
if (feilet()) process.exitCode = 1;
