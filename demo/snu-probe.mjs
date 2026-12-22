// Browser probe for a phone that turns with the sheet open (bar/useApen.ts), and for the low sheet over a landscape
// keyboard (`data-lav` in bar.css). Run: node demo/snu-probe.mjs [folder for screenshots]. Exits 1 when a line fails.
// The keyboard is simulated through `visualViewport`; Safari's own behaviour needs a phone.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/** Upright: width, height and keyboard. On its side, one that is 760 px or more asks for the desktop form. */
const TELEFONER = [[320, 568, 253], [375, 667, 336], [390, 844, 336], [430, 932, 336], [768, 1024, 336]];

/** Several lines upright, fewer on its side. */
const UTKAST = "et utkast som er langt nok til å brytes over flere linjer på en smal skjerm ".repeat(2).trim();

const falskTastatur = () => {
  const vv = Object.assign(new EventTarget(), { width: innerWidth, height: innerHeight, offsetLeft: 0, offsetTop: 0,
    scale: 1 });
  Object.defineProperty(window, "visualViewport", { value: vv });
  window.synlig = (h) => {
    Object.assign(vv, { width: innerWidth, height: h ?? innerHeight });
    vv.dispatchEvent(new Event("resize"));
  };
};

const les = () => {
  const boks = (velger) => document.querySelector(velger)?.getBoundingClientRect();
  const inne = (b) => !!b && b.width > 0 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth
    && b.bottom <= visualViewport.height;
  const felt = document.querySelector(".cw-bar-field");
  /** The height the field's text needs at the width it has now (bar/Komponist.tsx). */
  const riktigHoyde = (el) => {
    const naa = el.style.height;
    el.style.height = "auto";
    const riktig = `${Math.min(140, el.scrollHeight)}px`;
    el.style.height = naa;
    return riktig;
  };
  return {
    form: document.querySelector(".cw-bar").dataset.flate, ark: !!boks(".cw-bar-sheet"),
    fokus: document.activeElement.className, tekst: felt?.value,
    felt: inne(boks(".cw-bar-field")), send: inne(boks(".cw-bar-send")),
    hoyde: !felt || felt.style.height === riktigHoyde(felt),
    lukk: inne(boks(".cw-bar-sheet-head [aria-label='Lukk']")),
  };
};

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
let feil = 0;
const krev = (navn, r, ventet) => {
  const brudd = Object.keys(ventet).filter((k) => r[k] !== ventet[k]);
  if (brudd.length) feil += 1;
  const vist = JSON.stringify({ ...r, tekst: r.tekst?.length });
  process.stdout.write(`${brudd.length ? "FAIL" : "ok  "} ${navn} ${vist} ${brudd.join(" ")}\n`);
};

for (const [kort, lang, tastatur] of TELEFONER) {
  const smal = kort < 760;
  const page = await browser.newPage({ viewport: { width: kort, height: lang }, hasTouch: true, isMobile: true });
  await page.addInitScript(falskTastatur);
  const feilmeldinger = [];
  page.on("pageerror", (e) => feilmeldinger.push(e.message));
  await page.addInitScript(() => addEventListener("error", (e) => { window.sisteFeil = e.message; }));
  await page.goto(`${server.resolvedUrls.local[0]}${smal ? "" : "?mobil=960"}`, { waitUntil: "networkidle" });
  const snu = async (width, height, over) => {
    await page.setViewportSize({ width, height });
    await page.evaluate((h) => window.synlig(h), over);
    await page.waitForTimeout(400);
    return page.evaluate(les);
  };
  await page.locator(".cw-bar-pill").tap();
  await page.locator(".cw-bar-field").fill(UTKAST);
  const skriver = { form: "mobil", ark: true, fokus: "cw-bar-field", tekst: UTKAST, felt: true, send: true,
    hoyde: true };
  const navn = `${kort}x${lang}`;
  krev(`${navn} on its side, 142 px over the keyboard`, await snu(lang, kort, 142), { ...skriver, lukk: false });
  if (process.argv[2]) await page.screenshot({ path: `${process.argv[2]}/snu-${lang}x${kort}.png` });
  krev(`${navn} upright again, with the keyboard`, await snu(kort, lang, lang - tastatur), { ...skriver, lukk: true });
  krev(`${navn} on its side, no keyboard`, await snu(lang, kort), { ...skriver, lukk: true });
  // A field of the app's in the head: it must not go away with the head when its own keyboard comes up.
  await page.evaluate(() => {
    const sok = document.querySelector(".cw-bar-sheet-head").appendChild(document.createElement("input"));
    sok.className = "sok";
    sok.focus();
  });
  krev(`${navn} on its side, typing in the head`, await snu(lang, kort, 142), { fokus: "sok", lukk: true, send: true });
  await page.evaluate(() => { document.querySelector(".sok").remove(); window.synlig(); });
  await page.locator(".cw-bar-sheet-head [aria-label='Lukk']").tap();
  await page.waitForTimeout(400);
  const bred = lang >= 760;
  const r = await page.evaluate(les);
  krev(`${navn} closed on its side`, r, { ark: false, form: bred ? "desktop" : "mobil",
    fokus: bred ? "cw-bar" : "cw-bar-pill", tekst: bred ? UTKAST : undefined });
  krev(`${navn} upright, closed`, await snu(kort, lang), { ark: false, form: "mobil" });
  const sisteFeil = await page.evaluate(() => window.sisteFeil);
  krev(`${navn} no error on the window`, { feil: [...feilmeldinger, sisteFeil].filter(Boolean).join() }, { feil: "" });
  await page.close();
}
await browser.close();
await server.close();
process.exitCode = feil ? 1 : 0;
