// Browser probe for what stands in an answer, and for closing the thread without a keyboard. jsdom has no layout and no
// CSS layers, so none of this shows there. Run: node demo/svar-probe.mjs. Exits 1 when
// - a long code line is cut at the edge instead of wrapped, or makes the thread scroll sideways,
// - a filled button the app draws in a `data` part loses the app's own text colour,
// - at desktop width there is no ✕ that closes the thread, with a mouse or on touch, or a finger gets one under 44px.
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

async function svar(bredde, hoyde, touch) {
  const page = await browser.newPage({ viewport: { width: bredde, height: hoyde }, hasTouch: touch, isMobile: touch });
  await page.goto(`${server.resolvedUrls.local[0]}?scenario=kode`, { waitUntil: "networkidle" });
  const pille = page.locator(".cw-bar-pill");
  if (await pille.isVisible()) await pille.click();
  await page.locator(".cw-bar-field").fill("Hvordan kjører jeg den?");
  await page.keyboard.press("Enter");
  await page.locator('.cw-bar-message[data-tilstand="ferdig"]').waitFor();
  return page;
}

try {
  for (const [bredde, hoyde, touch] of [[1280, 800, false], [1024, 768, true], [390, 844, true], [320, 568, true]]) {
    const page = await svar(bredde, hoyde, touch);
    const navn = `${bredde}x${hoyde}${touch ? " touch" : ""}`;
    const mal = await page.evaluate(() => {
      const traad = document.querySelector(".cw-bar-thread");
      const kode = document.querySelector(".cw-bar-svar pre");
      const knapp = document.querySelector(".demo-knapp");
      return {
        traad: [traad.scrollWidth, traad.clientWidth], kode: [kode.scrollWidth, kode.clientWidth],
        hoyre: Math.ceil(kode.querySelector("code").getBoundingClientRect().right), kant: Math.floor(traad.getBoundingClientRect().right),
        farge: getComputedStyle(knapp).color,
      };
    });
    sjekk(`${navn} code wraps`, mal.kode[0] <= mal.kode[1] && mal.hoyre <= mal.kant, mal);
    sjekk(`${navn} thread does not scroll sideways`, mal.traad[0] <= mal.traad[1], mal.traad);
    sjekk(`${navn} the app's button keeps its colour`, mal.farge === "rgb(255, 255, 255)", mal.farge);
    if (bredde >= 760) {
      const lukk = page.locator(".cw-bar-thread-lukk");
      const synlig = (await lukk.count()) > 0 && await lukk.isVisible();
      sjekk(`${navn} ✕ is there`, synlig, synlig);
      if (synlig) {
        const b = await lukk.boundingBox();
        if (touch) sjekk(`${navn} ✕ is 44px`, b.width >= 44 && b.height >= 44, b);
        const under = await page.evaluate(() => {
          const l = document.querySelector(".cw-bar-thread-lukk").getBoundingClientRect();
          return [...document.querySelectorAll(".cw-bar-message")].some((m) => {
            const r = m.getBoundingClientRect();
            return r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top;
          });
        });
        sjekk(`${navn} ✕ covers no message`, !under, under);
        await (touch ? lukk.tap() : lukk.click());
        sjekk(`${navn} ✕ closes the thread`, (await page.locator(".cw-bar-thread").count()) === 0, "open");
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(feil ? `${feil} of ${sjekker} checks failed` : `ok: ${sjekker} checks`);
process.exit(feil ? 1 : 0);
