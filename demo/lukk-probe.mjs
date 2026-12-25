// Browser probe for closing the bar's conversation with a mouse and bringing it back (docs/bar-contract.md § The
// thread's height, and closing and reopening). Run: node demo/lukk-probe.mjs [folder for screenshots]. Exits 1 when
// - on a computer with a mouse, ✕ is not visible, not hit-testable or not last at the top right of the thread, on a
//   short or a long answer, with or without `onEgenSide`,
// - ✕ does not close the thread with the focus in the field and its text kept,
// - a click in the field does not bring the same thread back, or focus alone does,
// - `storreKnapp={false}` shows «Større», or its thread is not the normal height and scrolling,
// - the phone's sheet or `visning="side"` has the row.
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

async function spor(page, tekst) {
  await page.locator(".cw-bar textarea").fill(tekst);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Stopp" }).waitFor();
  await page.getByRole("button", { name: "Send" }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(200);
}

/** Whether ✕ can be seen and hit where it stands, and where that is against the thread. */
const kryss = (page) => page.evaluate(() => {
  const k = document.querySelector(".cw-bar-thread-lukk");
  if (!k) return { synlig: false };
  const r = k.getBoundingClientRect();
  const t = document.querySelector(".cw-bar-thread").getBoundingClientRect();
  const treff = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return {
    synlig: r.width > 0 && r.height > 0 && getComputedStyle(k).visibility === "visible",
    treffes: k.contains(treff), over: r.bottom <= t.top + 1, fraHoyre: Math.round(t.right - r.right),
    sist: k.parentElement.lastElementChild === k, navn: k.getAttribute("aria-label"),
  };
});
const synligOk = (m) => m.synlig && m.treffes && m.over && m.sist && m.navn === "Lukk" && m.fraHoyre >= 0 && m.fraHoyre <= 16;
const skjult = async (page) => (await page.locator(".cw-bar-thread").count()) === 0;
const iFeltet = (page) => page.evaluate(() => document.activeElement === document.querySelector(".cw-bar textarea"));
/** A real click of the mouse, on whatever is at the field's middle. */
async function klikkFeltet(page) {
  const b = await page.locator(".cw-bar textarea").boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}

for (const [width, height] of [[1440, 900], [1024, 768]]) {
  for (const egenside of [true, false]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${base}${egenside ? "?egenside=1" : ""}`, { waitUntil: "networkidle" });
    const navn = `${width}x${height}${egenside ? "" : " uten onEgenSide"}`;
    for (const lengde of ["kort", "lang"]) {
      if (lengde === "lang") await page.selectOption("#scenario", "lang");
      await spor(page, lengde === "lang" ? "Fortell alt" : "Hva er neste steg?");
      await page.mouse.move(0, 0);
      const m = await kryss(page);
      if (mappe) await page.screenshot({ path: `${mappe}/lukk-${width}-${egenside ? "egenside" : "uten"}-${lengde}.png` });
      krev(`${navn} ${lengde}: ✕ synlig, treffbar, sist øverst til høyre`, synligOk(m), m);
      if (!m.synlig) continue;
      const tekst = await page.locator(".cw-bar-thread").innerText();
      await page.locator(".cw-bar textarea").fill("et halvt spørsmål");
      await page.locator(".cw-bar-thread-lukk").click();
      krev(`${navn} ${lengde}: ✕ skjuler samtalen`, await skjult(page), null);
      krev(`${navn} ${lengde}: fokus i feltet, teksten står`,
        (await iFeltet(page)) && (await page.locator(".cw-bar textarea").inputValue()) === "et halvt spørsmål", null);
      // Away and back by keyboard: focus alone.
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      krev(`${navn} ${lengde}: fokus alene åpner ikke`, (await iFeltet(page)) && (await skjult(page)), null);
      await klikkFeltet(page);
      await page.waitForTimeout(100);
      const igjen = (await skjult(page)) ? null : await page.locator(".cw-bar-thread").innerText();
      krev(`${navn} ${lengde}: klikk i feltet viser samme samtale`, igjen === tekst && (await iFeltet(page)), null);
      await page.locator(".cw-bar textarea").fill("");
    }
    await page.close();
  }

  const uten = await browser.newPage({ viewport: { width, height } });
  await uten.goto(`${base}?scenario=lang&storre=0`, { waitUntil: "networkidle" });
  await spor(uten, "Fortell alt");
  const m = await uten.locator(".cw-bar-thread").evaluate((el) => ({ hoyde: el.clientHeight, innhold: el.scrollHeight }));
  krev(`${width}x${height} storreKnapp={false}: ingen «Større»`,
    (await uten.getByRole("button", { name: "Større" }).count()) === 0, null);
  krev(`${width}x${height} storreKnapp={false}: vanlig høyde, og den ruller`,
    m.hoyde <= Math.max(182, height * 0.35) && m.innhold > m.hoyde, m);
  await uten.close();
}

const tlf = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await tlf.goto(`${base}?scenario=lang`, { waitUntil: "networkidle" });
await tlf.locator(".cw-bar-pill").tap();
await tlf.locator(".cw-bar-sheet textarea").fill("Fortell alt");
await tlf.locator(".cw-bar-sheet").getByRole("button", { name: "Send" }).tap();
await tlf.locator(".cw-bar-sheet").getByRole("button", { name: "Stopp" }).waitFor();
krev("arket på telefon har ingen rad over samtalen", (await tlf.locator(".cw-bar-thread-topp").count()) === 0, null);
await tlf.close();

const side = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await side.goto(`${base}?egenside=side`, { waitUntil: "networkidle" });
await spor(side, "Hva er neste steg?");
krev("visning=\"side\" har ingen rad over samtalen", (await side.locator(".cw-bar-thread-topp").count()) === 0, null);
await browser.close();
await server.close();
console.log(feil ? `${feil} failed` : "all ok");
process.exit(feil ? 1 : 0);
