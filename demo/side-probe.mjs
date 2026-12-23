// Browser probe for the conversation as a page (`visning="side"`, docs/bar-contract.md § A page of its own). Run:
// node demo/side-probe.mjs [folder for screenshots]. Exits 1 when, on a computer or a phone, upright or on its side,
// - the thread does not take the room above the field, or thread and field do not share one column (at most 720px),
// - something can close it (✕, Esc, «Større»), or a phone gets a pill or a sheet,
// - the page scrolls sideways, or a finger gets a button under 44px,
// - an answer that runs is lost when the bar becomes a page, or the page a bar.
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

for (const [width, height, touch] of [[1440, 900, false], [820, 1180, true], [390, 844, true], [844, 390, true]]) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const navn = `${width}x${height}`;
  await page.goto(`${base}?egenside=side&scenario=lang`, { waitUntil: "networkidle" });
  krev(`${navn} tom samtale viser appens egen tekst`, await page.getByText("Hva lurer du på?").isVisible(), null);
  krev(`${navn} ingen pille`, (await page.locator(".cw-bar-pill, .cw-bar-sheet").count()) === 0, null);
  await page.locator(".cw-bar textarea").fill("Fortell alt");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Stopp" }).waitFor();
  await page.getByRole("button", { name: "Send" }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(200);
  const m = await page.evaluate(() => {
    const r = (v) => document.querySelector(v).getBoundingClientRect();
    const [bar, traad, felt] = [r(".cw-bar"), r(".cw-bar-thread"), r(".cw-bar-composer")];
    const svar = r('.cw-bar-message[data-rolle="assistent"]');
    const knapper = [...document.querySelectorAll(".cw-bar-composer button")].map((b) => b.getBoundingClientRect());
    return {
      traad: Math.round(traad.height), rom: Math.round(bar.height - (bar.bottom - felt.top)), kolonne: Math.round(felt.width),
      skjev: Math.round(Math.abs(svar.left - felt.left)), bunn: Math.round(innerHeight - felt.bottom),
      lavest: Math.round(Math.min(...knapper.map((k) => Math.min(k.width, k.height)))),
      sideveis: document.documentElement.scrollWidth - innerWidth,
    };
  });
  if (mappe) await page.screenshot({ path: `${mappe}/side-${navn}.png` });
  krev(`${navn} samtalen fyller plassen over feltet`, m.rom - m.traad <= 40 && m.bunn >= 0, m);
  krev(`${navn} samtalen og feltet står i samme spalte`, m.kolonne <= 720 && m.skjev <= 1, m);
  krev(`${navn} ingen sideveis rulling`, m.sideveis <= 0, m.sideveis);
  if (touch) krev(`${navn} knappene er store nok for en finger`, m.lavest >= 44, m.lavest);
  krev(`${navn} ingen knapp lukker samtalen`, (await page.locator(".cw-bar-thread-topp").count()) === 0, null);
  await page.locator(".cw-bar textarea").focus();
  await page.keyboard.press("Escape");
  krev(`${navn} Esc lukker den ikke`, await page.locator(".cw-bar-thread").isVisible(), null);
  await page.close();
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(`${base}?egenside=1&scenario=lang`, { waitUntil: "networkidle" });
await page.locator(".cw-bar textarea").fill("Fortell alt");
await page.keyboard.press("Enter");
await page.locator('.cw-bar-message[data-rolle="assistent"]').getByText(/\w{3}/).first().waitFor();
const tekst = () => page.locator(".cw-bar-thread").innerText();
const for1 = (await tekst()).length;
await page.getByRole("button", { name: "Åpne på egen side" }).click();
krev("svaret går videre når baren blir en side", await page.getByRole("button", { name: "Stopp" }).isVisible(), null);
await page.waitForTimeout(400);
const paSiden = (await tekst()).length;
await page.getByRole("button", { name: "Tilbake" }).click();
await page.getByRole("button", { name: "Send" }).waitFor({ timeout: 60_000 });
const etter = await tekst();
krev("og når siden blir en bar igjen", paSiden >= for1 && etter.length > paSiden && !/Stoppet/.test(etter), [for1, paSiden, etter.length]);
await browser.close();
await server.close();
console.log(feil ? `${feil} failed` : "all ok");
process.exit(feil ? 1 : 0);
