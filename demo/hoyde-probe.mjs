// Browser probe for how much of the page the bar's conversation takes (docs/bar-contract.md § The thread's height). Run:
// node demo/hoyde-probe.mjs [folder for screenshots]. Exits 1 when, on a computer,
// - a long answer takes more than about a third of the window, or «Større» does not give it clearly more,
// - «Større» shows on a short answer, or its state is not told, or the newest line is lost when the height changes,
// - «Åpne på egen side» is missing, or shows without `onEgenSide`,
// - or when any of the three buttons shows in the phone's sheet.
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
const maal = (page) => page.locator(".cw-bar-thread").evaluate((el) => ({
  andel: Math.round((el.clientHeight / innerHeight) * 100), hoyde: el.clientHeight, innhold: el.scrollHeight,
  fraBunn: Math.round(el.scrollHeight - el.scrollTop - el.clientHeight),
}));
const knapp = (page, navn) => page.locator(".cw-bar-thread-topp").getByRole("button", { name: navn, exact: true });

async function spor(page, tekst) {
  await page.locator(".cw-bar textarea").fill(tekst);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Stopp" }).waitFor();
  await page.getByRole("button", { name: "Send" }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(200);
}

for (const [width, height] of [[1440, 900], [1280, 700], [1024, 560]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${base}?egenside=1`, { waitUntil: "networkidle" });
  const navn = `${width}x${height}`;
  await spor(page, "Hva er neste steg?");
  const kort = await maal(page);
  if (kort.innhold <= kort.hoyde) krev(`${navn} kort svar har ikke «Større»`, (await knapp(page, "Større").count()) === 0, kort);
  await page.selectOption("#scenario", "lang");
  await spor(page, "Fortell alt");
  const liten = await maal(page);
  if (mappe) await page.screenshot({ path: `${mappe}/hoyde-${navn}-liten.png` });
  krev(`${navn} langt svar tar rundt en tredel`, liten.hoyde <= Math.max(182, height * 0.35), liten);
  await knapp(page, "Større").click();
  await page.waitForTimeout(200);
  const stor = await maal(page);
  if (mappe) await page.screenshot({ path: `${mappe}/hoyde-${navn}-stor.png` });
  krev(`${navn} «Større» gir klart mer`, stor.hoyde > liten.hoyde * 1.4 && stor.andel <= 73, stor);
  krev(`${navn} siste linje vises fortsatt`, stor.fraBunn <= 1, stor);
  await knapp(page, "Mindre").click();
  await page.waitForTimeout(200);
  const igjen = await maal(page);
  krev(`${navn} «Mindre» går tilbake`, igjen.hoyde === liten.hoyde && igjen.fraBunn <= 1, igjen);
  await knapp(page, "Åpne på egen side").click();
  krev(`${navn} «Åpne på egen side» sier fra til appen`, (await page.locator('.cw-bar[data-visning="side"]').count()) === 1, null);
  const sideveis = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  krev(`${navn} ingen sideveis rulling`, sideveis <= 0, sideveis);
  await page.close();
}

const uten = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await uten.goto(`${base}?scenario=lang`, { waitUntil: "networkidle" });
await spor(uten, "Fortell alt");
krev("uten onEgenSide finnes ikke knappen", (await knapp(uten, "Åpne på egen side").count()) === 0, null);
await uten.close();

const tlf = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await tlf.goto(`${base}?scenario=lang&egenside=1`, { waitUntil: "networkidle" });
await tlf.locator(".cw-bar-pill").tap();
await tlf.locator(".cw-bar-sheet textarea").fill("Fortell alt");
await tlf.locator(".cw-bar-sheet").getByRole("button", { name: "Send" }).tap();
await tlf.locator(".cw-bar-sheet").getByRole("button", { name: "Stopp" }).waitFor();
krev("arket på telefon har ingen av knappene", (await tlf.locator(".cw-bar-thread-topp").count()) === 0, null);
await browser.close();
await server.close();
console.log(feil ? `${feil} failed` : "all ok");
process.exit(feil ? 1 : 0);
