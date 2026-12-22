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
  await page.waitForTimeout(400); // the sheet has slid in
}

async function bilde(page, navn) {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${out}${navn}.png` });
}

/** A visual viewport the script sizes, and a grey box where the keyboard would be. */
const falskTastatur = () => {
  const vv = Object.assign(new EventTarget(), { height: innerHeight, offsetTop: 0, scale: 1 });
  Object.defineProperty(window, "visualViewport", { value: vv });
  window.tastatur = (hoyde) => {
    vv.height = innerHeight - hoyde;
    vv.dispatchEvent(new Event("resize"));
    const el = document.body.appendChild(document.createElement("div"));
    el.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${hoyde}px;background:#d1d3d9;z-index:99`;
  };
};

const skjul = (page) => page.locator(".cw-bar-sheet-head [aria-label='Lukk']").click();

/** The sheet's own states at 390 px: start chips, keyboard, and the capsule running, done and failed. */
async function kjorArk(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "light", hasTouch: true });
  await page.addInitScript(falskTastatur);
  const apne = async (scenario) => {
    await page.goto(`${base}?scenario=${scenario}`, { waitUntil: "networkidle" });
    await page.locator(".cw-bar-pill").tap();
    await page.waitForTimeout(400);
  };
  await apne("lang");
  await bilde(page, "ark-startforslag-390");
  await skriv(page, SPORSMAL);
  await page.keyboard.press("Enter");
  await page.locator('.cw-bar-message[data-tilstand="ferdig"]').waitFor({ timeout: 15000 });
  await page.evaluate(() => window.tastatur(336));
  await page.waitForTimeout(200);
  await bilde(page, "ark-tastatur-390");
  for (const [scenario, tilstand] of [["treg", "jobber"], ["normal", "ferdig"], ["feil", "feil"]]) {
    await apne(scenario);
    await skriv(page, SPORSMAL);
    await page.keyboard.press("Enter");
    await skjul(page);
    await page.locator(`.cw-bar-capsule[data-tilstand="${tilstand}"]`).waitFor({ timeout: 15000 });
    if (tilstand === "jobber") await page.waitForTimeout(2100);
    await bilde(page, `kapsel-${tilstand}-390`);
  }
  await page.close();
}

/** 1, 3 and 8 context chips at 1280 and 390 px: the sheet is open on the phone, the bar is the desktop's own. */
async function kjorKontekst(browser, base) {
  for (const [bredde, hoyde] of [[1280, 800], [390, 844]]) {
    for (const antall of [1, 3, 8]) {
      const page = await browser.newPage({ viewport: { width: bredde, height: hoyde }, hasTouch: bredde < 760 });
      await page.goto(`${base}?chips=${antall}`, { waitUntil: "networkidle" });
      if (bredde < 760) {
        await page.locator(".cw-bar-pill").tap();
        await page.waitForTimeout(400);
      }
      await bilde(page, `kontekst-${antall}-${bredde}`);
      await page.close();
    }
  }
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
  await kjorArk(browser, base);
  await kjorKontekst(browser, base);
  await inlineBilder(browser, base, out);
} finally {
  await browser.close();
  await server.close();
}
