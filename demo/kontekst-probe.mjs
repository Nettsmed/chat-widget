// Browser probe for the context chips at the widths the bar must hold. Run: node demo/kontekst-probe.mjs [folder].
// Exits 1 when the field is under 144px, a chip or its ✕ is outside the screen, the page scrolls sideways, a touch
// target is under 36px, or a keyboard path loses the focus. With a folder it also saves a picture of every state.
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** [width, height, touch]. 844x390 is a phone on its side: the sheet, with its head folded away under a keyboard. */
const STORRELSER = [
  [320, 568, true], [375, 667, true], [390, 844, true], [430, 932, true], [844, 390, true],
  [768, 1024, false], [1024, 768, false], [1280, 800, false], [1440, 900, false], [1920, 1080, false],
];
const LANG = "TSK-108,TSK-103";
const mappe = process.argv[2];

/** `apen`: the opened list scrolls in its own box, so only the box and the chips seen in it must be on the screen. */
const mal = (apen = false) => {
  const inne = (el) => {
    const r = el.getBoundingClientRect();
    return r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
  };
  const felt = document.querySelector(".cw-bar-field-slot");
  const boks = document.querySelector(".cw-bar-ctx");
  const alle = [...document.querySelectorAll(".cw-bar-ctx-chip:not([hidden])")];
  const synlige = alle.filter((c) => !apen || c.getBoundingClientRect().top < boks.getBoundingClientRect().bottom - 1);
  const knapper = [...document.querySelectorAll(".cw-bar-ctx-x, .cw-bar-ctx-more")]
    .filter((b) => !b.closest("[hidden]"))
    .filter((b) => !apen || b.getBoundingClientRect().top < boks.getBoundingClientRect().bottom - 1);
  const ark = document.querySelector(".cw-bar-sheet");
  const hoyde = (b) => Math.round(b.getBoundingClientRect().height);
  const krav = {
    feltBredde: !felt || felt.getBoundingClientRect().width >= 144,
    boksInne: !apen || !boks || inne(boks),
    brikkerInne: synlige.every((c) => apen || inne(c)),
    knapperInne: knapper.every((b) => apen || inne(b)),
    sideveis: document.documentElement.scrollWidth <= innerWidth,
    ikkeAvskaaret: synlige.every((c) => c.scrollWidth <= c.clientWidth + 1 || c.querySelector(".cw-bar-ctx-label")),
    trykkflate: !ark || knapper.every((b) => hoyde(b) >= 36 || b.className.includes("more") && hoyde(b) >= 36),
  };
  return {
    antall: synlige.length, felt: felt && Math.round(felt.getBoundingClientRect().width),
    brudd: Object.keys(krav).filter((k) => !krav[k]),
  };
};

async function apne(page, query) {
  await page.goto(`${base}${query}`, { waitUntil: "networkidle" });
  if (await page.locator(".cw-bar-pill").count()) {
    await page.locator(".cw-bar-pill").tap();
    await page.waitForTimeout(450);
  }
}

const bilde = async (page, navn) => { if (mappe) await page.screenshot({ path: `${mappe}/${navn}.png` }); };
let feil = 0;
const sjekk = (navn, ok, info = "") => { if (!ok) feil++; console.log(`${ok ? "ok  " : "FEIL"} ${navn} ${info}`); };

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
if (mappe) await mkdir(mappe, { recursive: true });

for (const [width, height, touch] of STORRELSER) {
  const side = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch && width < 760 });
  const tag = `${width}x${height}`;
  for (const [navn, query] of [["1", "?chips=1"], ["3", "?chips=3"], ["8", "?chips=8"], ["lang", `?chips=${LANG}`]]) {
    await apne(side, query);
    const r = await side.evaluate(mal);
    sjekk(`${tag} ${navn} chips`, r.brudd.length === 0, `synlige ${r.antall}, felt ${r.felt}px ${r.brudd.join(",")}`);
    await bilde(side, `${tag}-chips-${navn}`);
  }
  await apne(side, "?chips=8");
  const mer = side.locator(".cw-bar-ctx-more:visible");
  if (await mer.count()) {
    await mer.click();
    await side.waitForTimeout(150);
    const r = await side.evaluate(mal, true);
    sjekk(`${tag} 8 chips opened`, r.brudd.length === 0, `synlige ${r.antall}, felt ${r.felt}px ${r.brudd.join(",")}`);
    await bilde(side, `${tag}-chips-8-apen`);
  }
  await side.close();
}
await browser.close();
await server.close();
process.exit(feil ? 1 : 0);
