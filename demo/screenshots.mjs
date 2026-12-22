// Light screenshots of the demo at 1440 and 390 px, one per scenario, into docs/screenshots/, and of the inline card
// at 1280 and 390 px (inline-screenshots.mjs). Starts its own Vite
// server. Uses Playwright's Chromium (`npx playwright install chromium`) and falls back to the system Chrome.
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";
import { inlineBilder } from "./inline-screenshots.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const out = fileURLToPath(new URL("../docs/screenshots/", import.meta.url));
const SPORSMAL = "Hva er neste steg?";

/** Scenario → what to wait for before the picture. `treg` is caught while its slow tool step runs. */
const SCENARIOER = {
  normal: '.cw-bar-message[data-tilstand="ferdig"]',
  treg: 'li[data-aktiv]:has-text("Søker i tidligere samtaler")',
  feil: ".cw-bar-error",
  brudd: ".cw-bar-error",
  lang: '.cw-bar-message[data-tilstand="ferdig"]',
};
const BREDDER = [[1440, 900], [390, 844]];

async function nettleser() {
  try {
    return await chromium.launch();
  } catch {
    return chromium.launch({ channel: "chrome" });
  }
}

/** Opens the bar (the pill on mobile) and types `tekst` into the field. */
async function skriv(page, tekst) {
  const pille = page.locator(".cw-bar-pill");
  if (await pille.isVisible()) await pille.click();
  await page.locator(".cw-bar-field").fill(tekst);
}

async function bilde(page, navn) {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${out}${navn}.png` });
}

async function kjor(browser, base) {
  for (const [bredde, hoyde] of BREDDER) {
    const page = await browser.newPage({ viewport: { width: bredde, height: hoyde }, colorScheme: "light" });
    await page.goto(`${base}?scenario=normal`, { waitUntil: "networkidle" });
    await bilde(page, `bar-tom-${bredde}`);
    await skriv(page, "w fre");
    await bilde(page, `bar-kommando-${bredde}`);
    for (const [scenario, ferdig] of Object.entries(SCENARIOER)) {
      await page.goto(`${base}?scenario=${scenario}`, { waitUntil: "networkidle" });
      await skriv(page, SPORSMAL);
      await page.keyboard.press("Enter");
      await page.locator(ferdig).first().waitFor({ timeout: 15000 });
      await bilde(page, `bar-${scenario}-${bredde}`);
    }
    await page.close();
  }
}

await mkdir(out, { recursive: true });
const server = await createServer({ root, logLevel: "error", server: { host: "127.0.0.1", port: 5182 } });
await server.listen();
const base = server.resolvedUrls?.local[0] ?? "http://127.0.0.1:5182/";
const browser = await nettleser();
try {
  await kjor(browser, base);
  await inlineBilder(browser, base, out);
} finally {
  await browser.close();
  await server.close();
}
