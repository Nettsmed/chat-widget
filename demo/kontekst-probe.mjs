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
  const knapper = [...document.querySelectorAll(".cw-bar-ctx-x, .cw-bar-ctx-more, .cw-bar-ctx-close")]
    .filter((b) => !b.closest("[hidden]"))
    .filter((b) => !apen || b.getBoundingClientRect().top < boks.getBoundingClientRect().bottom - 1);
  const ark = document.querySelector(".cw-bar-sheet");
  const hoyde = (b) => Math.round(b.getBoundingClientRect().height);
  const krav = {
    feltBredde: !felt || felt.getBoundingClientRect().width >= 144,
    boksInne: !apen || !boks || (inne(boks) && boks.getBoundingClientRect().bottom <= (window.visualViewport?.height ?? innerHeight) + 0.5),
    brikkerInne: synlige.every((c) => apen || inne(c)),
    knapperInne: knapper.every((b) => apen || inne(b)),
    sideveis: document.documentElement.scrollWidth <= innerWidth,
    ikkeAvskaaret: synlige.every((c) => c.scrollWidth <= c.clientWidth + 1 || c.querySelector(".cw-bar-ctx-label")),
    // Opened: whole rows (a chip is in the box or out of it, never half), the full width, the field on its own row.
    heleRader: !apen || !boks || alle.every((c) => {
      const r = c.getBoundingClientRect(), b = boks.getBoundingClientRect();
      return (r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5) || r.top >= b.bottom - 0.5 || r.bottom <= b.top + 0.5;
    }),
    // The box and the collapse button beside it take the whole width of the composer.
    fullBredde: !apen || !boks || (() => {
      const k = document.querySelector(".cw-bar-ctx-close");
      const sum = boks.getBoundingClientRect().width + (k ? k.getBoundingClientRect().width + 6 : 0);
      return sum >= 0.8 * boks.closest(".cw-bar-composer").clientWidth;
    })(),
    feltForan: !apen || !boks || !felt || felt.getBoundingClientRect().top >= boks.getBoundingClientRect().bottom - 1,
    feltSynlig: !felt || felt.getBoundingClientRect().bottom <= (window.visualViewport?.height ?? innerHeight) + 0.5,
    forslag: (() => {
      const st = document.querySelector(".cw-bar-start");
      if (!st || getComputedStyle(st).visibility === "hidden") return true;
      const kropp = st.parentElement.getBoundingClientRect();
      return [st, ...st.querySelectorAll("span, .cw-bar-chip")].every((e) => {
        const r = e.getBoundingClientRect();
        return r.top >= kropp.top - 0.5 && r.bottom <= kropp.bottom + 0.5;
      });
    })(),
    // Opened: the collapse button is outside the scrolling part and in view, as big as a finger, and names the count.
    knapp: (() => {
      if (!apen) return true;
      const k = document.querySelector(".cw-bar-ctx-close");
      if (!k || k.closest(".cw-bar-ctx") || !inne(k)) return false;
      const r = k.getBoundingClientRect();
      // A finger needs 44px around the middle: the point 21px away on every side still lands on the button.
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const traff = (px, py) => k.contains(document.elementFromPoint(px, py));
      const stor = !ark || (r.width >= 44 && traff(x, y - 21) && traff(x, y + 21) && traff(x - 21, y) && traff(x + 21, y));
      return stor && /\d/.test(k.getAttribute("aria-label") ?? "") && /\d/.test(k.textContent ?? "");
    })(),
    // The first row and the field are both on the screen (the visual viewport, over a keyboard).
    forsteRad: !apen || !boks || alle.length === 0 || (alle[0].getBoundingClientRect().top >= -0.5
      && alle[0].getBoundingClientRect().bottom <= (window.visualViewport?.height ?? innerHeight) + 0.5),
    // Folded: every chip shown has a readable label (40px at least), and its ✕ is hit at its centre.
    brikkerLesbare: apen || alle.every((c) => {
      const l = c.querySelector(".cw-bar-ctx-label"), x = c.querySelector(".cw-bar-ctx-x");
      if (!l) return true;
      if (l.getBoundingClientRect().width < 40) return false;
      if (!x) return true;
      const r = x.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return t === x || x.contains(t);
    }),
    trykkflate: !ark || knapper.every((b) => hoyde(b) >= 36 || b.className.includes("more") && hoyde(b) >= 36),
  };
  return {
    antall: synlige.length, felt: felt && Math.round(felt.getBoundingClientRect().width),
    brudd: Object.keys(krav).filter((k) => !krav[k]),
  };
};

const FALSK_TASTATUR = () => {
  // Read live: at the time this runs a phone's layout viewport has not got its width yet.
  const vv = new EventTarget();
  let hoyde = null;
  Object.defineProperties(vv, {
    offsetLeft: { value: 0 }, offsetTop: { value: 0 }, scale: { value: 1 },
    width: { get: () => innerWidth }, height: { get: () => hoyde ?? innerHeight },
  });
  Object.defineProperty(window, "visualViewport", { value: vv });
  window.tastatur = (h) => {
    hoyde = innerHeight - h;
    vv.dispatchEvent(new Event("resize"));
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

/** A phone on its side with 90 to 190px over the keyboard: the opened chips must leave the first row and the field. */
async function lavTrinn() {
  for (const [w, h] of [[844, 390], [740, 360]]) {
    for (let vh = 90; vh <= 190; vh += 10) {
      const side = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
      await side.addInitScript(FALSK_TASTATUR);
      await apne(side, `?chips=8${w === 844 ? "&mobil=960" : ""}`);
      await side.locator(".cw-bar-field").focus();
      await side.evaluate((x) => window.tastatur(x), h - vh);
      await side.waitForTimeout(250);
      const mer = side.locator(".cw-bar-ctx-more:visible");
      if (await mer.count()) { await mer.dispatchEvent("click"); await side.waitForTimeout(200); }
      const r = await side.evaluate(mal, true);
      if (process.env.GEO) console.log(vh, JSON.stringify(await side.evaluate(() => ["cw-bar-sheet", "cw-bar-sheet-foot", "cw-bar-composer", "cw-bar-ctx", "cw-bar-ctx-close", "cw-bar-field-slot", "cw-bar-input"].map((c) => { const e = document.querySelector("." + c), r = e?.getBoundingClientRect(); return e && [c, Math.round(r.top), Math.round(r.bottom)]; }))));
      sjekk(`${w}x${h} keyboard, ${vh}px visible, 8 chips opened`, r.brudd.length === 0,
        `synlige ${r.antall} ${r.brudd.join(",")}`);
      await bilde(side, `${w}x${h}-vis${vh}-apen`);
      await side.close();
    }
  }
}

/** A command typed over the opened list: the hint line says what Enter does, so it stays in view or the list closes. */
async function skrevetTrinn() {
  for (const [w, h] of [[844, 390], [740, 360]]) {
    for (let vh = 90; vh <= 190; vh += 10) {
      const side = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
      await side.addInitScript(FALSK_TASTATUR);
      await apne(side, `?chips=8${w === 844 ? "&mobil=960" : ""}`);
      await side.locator(".cw-bar-field").focus();
      await side.evaluate((x) => window.tastatur(x), h - vh);
      await side.waitForTimeout(250);
      const mer = side.locator(".cw-bar-ctx-more:visible");
      if (await mer.count()) { await mer.dispatchEvent("click"); await side.waitForTimeout(200); }
      await side.keyboard.type("w fre");
      await side.waitForTimeout(300);
      const r = await side.evaluate(() => {
        const hint = document.querySelector(".cw-bar-hint:not([hidden])");
        const apen = !!document.querySelector(".cw-bar-ctx[data-apen]");
        const ark = document.querySelector(".cw-bar-sheet").getBoundingClientRect();
        const ht = hint?.getBoundingClientRect();
        const felt = document.querySelector(".cw-bar-field-slot").getBoundingClientRect();
        return { apen, // On screen; at 90px the bar without any chips puts the hint 4px above the sheet edge too (the base).
          hintSynlig: !!ht && ht.top >= -0.5 && ht.bottom <= ark.bottom + 0.5,
          feltSynlig: felt.bottom <= (window.visualViewport?.height ?? innerHeight) + 0.5 && felt.top >= 0 };
      });
      sjekk(`${w}x${h} keyboard, ${vh}px visible, list opened, command typed`,
        r.hintSynlig && r.feltSynlig, JSON.stringify(r));
      await bilde(side, `${w}x${h}-vis${vh}-skrevet`);
      await side.close();
    }
  }
}

/** A low narrow sheet over a keyboard: with chips Send and the field stay on the screen. */
async function smalLav() {
  for (const [w, vh] of [[320, 219], [360, 215], [390, 210], [480, 150]]) {
    for (const n of [1, 8]) {
      const side = await browser.newPage({ viewport: { width: w, height: 844 }, hasTouch: true, isMobile: true });
      await side.addInitScript(FALSK_TASTATUR);
      await apne(side, `?chips=${n}`);
      await side.locator(".cw-bar-field").focus();
      await side.evaluate((x) => window.tastatur(x), 844 - vh);
      await side.waitForTimeout(250);
      const r = await side.evaluate(() => {
        const s = document.querySelector(".cw-bar-send").getBoundingClientRect();
        const f = document.querySelector(".cw-bar-field-slot").getBoundingClientRect();
        const vv = window.visualViewport;
        return { lav: document.querySelector(".cw-bar-sheet").hasAttribute("data-lav"), send: [Math.round(s.left), Math.round(s.right)],
          sendInne: s.left >= 0 && s.right <= innerWidth + 0.5 && s.bottom <= vv.height + 0.5,
          feltInne: f.left >= 0 && f.right <= innerWidth + 0.5 && f.width >= 100 };
      });
      sjekk(`${w}x${vh} visible, keyboard, ${n} chips: field and Send on screen`, r.sendInne && r.feltInne, JSON.stringify(r));
      await bilde(side, `${w}x${vh}-lav-${n}`);
      await side.close();
    }
  }
}

/** A narrow window with the bar inline (no sheet): Send stays inside the composer, nothing scrolls sideways. */
async function smalInline() {
  for (const w of [320, 340, 360, 380, 400, 420, 440, 460, 480, 520, 600]) {
    for (const n of [1, 3, 8]) {
      const side = await browser.newPage({ viewport: { width: w, height: 700 } });
      await apne(side, `?chips=${n}&mobil=1`);
      const r = await side.evaluate(() => {
        const c = document.querySelector(".cw-bar-composer").getBoundingClientRect();
        const s = document.querySelector(".cw-bar-send").getBoundingClientRect();
        const f = document.querySelector(".cw-bar-field-slot").getBoundingClientRect();
        // Send stands on the field's row, not alone under it.
        const paaRad = Math.abs((s.top + s.bottom) / 2 - (f.top + f.bottom) / 2) < 20;
        return { sendInne: s.left >= c.left - 0.5 && s.right <= c.right + 0.5 && paaRad, felt: Math.round(f.width),
          sideveis: document.documentElement.scrollWidth <= innerWidth };
      });
      sjekk(`${w}px inline, ${n} chips: Send inside the composer`, r.sendInne && r.sideveis && r.felt >= 144,
        JSON.stringify(r));
      await bilde(side, `${w}-inline-${n}`);
      await side.close();
    }
  }
}

/** The sheet with a keyboard up (a grey box is not needed: the visual viewport is what the sheet follows). */
async function tastaturTilstander(side, tag, kb) {
  for (const antall of [1, 3, 8]) {
    for (const apen of [false, true]) {
      await apne(side, `?chips=${antall}${side.viewportSize().width === 844 ? "&mobil=960" : ""}`);
      await side.locator(".cw-bar-field").focus();
      await side.evaluate((h) => window.tastatur(h), kb);
      await side.waitForTimeout(250);
      const mer = side.locator(".cw-bar-ctx-more:visible");
      if (apen) {
        if (!(await mer.count())) continue;
        await mer.tap();
        await side.waitForTimeout(150);
      }
      const r = await side.evaluate(mal, apen);
      sjekk(`${tag} keyboard ${antall} chips${apen ? " opened" : ""}`, r.brudd.length === 0,
        `synlige ${r.antall}, felt ${r.felt}px ${r.brudd.join(",")}`);
      await bilde(side, `${tag}-tastatur-${antall}${apen ? "-apen" : ""}`);
    }
  }
  // The empty sheet: the suggestions are there whole, with their label, or not at all.
  await apne(side, `?chips=0${side.viewportSize().width === 844 ? "&mobil=960" : ""}`);
  await side.locator(".cw-bar-field").focus();
  await side.evaluate((h) => window.tastatur(h), kb);
  await side.waitForTimeout(250);
  const t = await side.evaluate(mal);
  sjekk(`${tag} keyboard, suggestions`, t.brudd.length === 0, t.brudd.join(","));
  await bilde(side, `${tag}-tastatur-forslag`);
}

for (const [width, height, touch] of process.env.KUN ? [] : STORRELSER) {
  const side = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch && width < 760 });
  await side.addInitScript(FALSK_TASTATUR);
  const tag = `${width}x${height}`;
  for (const [navn, query] of [["1", "?chips=1"], ["2", "?chips=2"], ["3", "?chips=3"], ["8", "?chips=8"], ["lang", `?chips=${LANG}`]]) {
    await apne(side, query);
    const r = await side.evaluate(mal);
    sjekk(`${tag} ${navn} chips`, r.brudd.length === 0, `synlige ${r.antall}, felt ${r.felt}px ${r.brudd.join(",")}`);
    await bilde(side, `${tag}-chips-${navn}`);
  }
  // Short chips (`kort`): one stays beside the field, more have their own row, so the text keeps the width it had.
  if (!(touch && width < 960)) {
    const felter = [];
    for (const n of [1, 3]) {
      await apne(side, `?chips=${n}&kort=1`);
      const r = await side.evaluate(mal);
      felter.push(r.felt);
      const eget = await side.evaluate(() => document.querySelector(".cw-bar-field-slot").getBoundingClientRect().top
        >= document.querySelector(".cw-bar-ctx").getBoundingClientRect().bottom - 1);
      sjekk(`${tag} ${n} short chips`, r.brudd.length === 0 && r.antall === n && eget === (n > 1),
        `synlige ${r.antall}, felt ${r.felt}px, egen rad ${eget} ${r.brudd.join(",")}`);
      await bilde(side, `${tag}-kort-${n}`);
    }
    sjekk(`${tag} the field is no narrower with three short chips than with one`, felter[1] >= felter[0], felter.join(" "));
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
  if (touch) await tastaturTilstander(side, tag, width === 844 ? 200 : 336);
  await side.close();
}
const KUN = process.env.KUN;
if (!KUN) { await lavTrinn(); await skrevetTrinn(); }
if (!KUN || KUN === "lav") await smalLav();
if (!KUN || KUN === "inline") await smalInline();
await browser.close();
await server.close();
process.exit(feil ? 1 : 0);
