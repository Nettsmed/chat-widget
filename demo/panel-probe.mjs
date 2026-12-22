// Browser probe for the guest panel: what jsdom cannot see. Run: node demo/panel-probe.mjs, or with NETTLESER=webkit
// for the other engine. Exits 1 when, in either look and at any of the widths,
// - something is wider than the screen, or the page scrolls sideways,
// - anything to press is under 44px, or the button lies over the open panel,
// - the field is under 16px (iOS then zooms) or not level with Send,
// - the text of the button, the greeting or the footer has too little contrast,
// - Esc does not close and give the focus back, or Tab leaves an open sheet,
// - Stopp leaves the connection open, or an answer that broke off loses its text,
// - a new page in the same tab has lost the conversation, or a visitor who asked nothing left something in the tab,
// - Esc needs two presses after «Prøv igjen», or a suggestion on the screen is hidden from a screen reader (zoom),
// - a phone on its side gets the panel instead of the sheet.
import { chromium, webkit } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const adresse = (sok) => `${server.resolvedUrls.local[0]}panel.html?${sok}`;
const browser = await (process.env.NETTLESER === "webkit" ? webkit : chromium).launch();
let feil = 0;
let sjekker = 0;
const sjekk = (navn, ok, fikk) => {
  sjekker += 1;
  if (ok) return;
  feil += 1;
  console.log(`FAIL ${navn}: ${JSON.stringify(fikk)}`);
};

/** WCAG contrast of the element's text against the first filled background behind it. */
const kontrast = (page, velger) => page.locator(velger).first().evaluate((el) => {
  const tall = (f) => f.match(/[\d.]+/g).map(Number);
  const lys = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  let bak = el;
  while (bak && (tall(getComputedStyle(bak).backgroundColor)[3] ?? 1) === 0) bak = bak.parentElement;
  const [a, b] = [lys(tall(getComputedStyle(el).color)), lys(tall(getComputedStyle(bak).backgroundColor))].sort((x, y) => y - x);
  return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
});
const boks = (page, velger) => page.locator(velger).first().evaluate((el) => {
  const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
  return { left, right, top, bottom, width, height };
});
const sidelengs = (page) => page.evaluate(() => {
  const el = document.scrollingElement;
  const ut = [...document.querySelectorAll(".cw-panel *")].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && !e.closest(".cw-bar-sr") && (r.right > innerWidth + 1 || r.left < -1);
  }).map((e) => e.className);
  return { side: el.scrollWidth - el.clientWidth, ut };
});
/** Buttons in the panel that a finger would miss. */
const smaa = (page) => page.evaluate(() => [...document.querySelectorAll(".cw-panel button")]
  .map((b) => [b.textContent || b.ariaLabel, b.getBoundingClientRect()])
  .filter(([, r]) => r.width > 0 && (r.width < 43.5 || r.height < 43.5)).map(([n, r]) => [n, r.width, r.height]));
const sporr = async (page, tekst) => {
  await page.locator(".cw-bar-field").fill(tekst);
  await page.keyboard.press("Enter");
};
const sisteTilstand = (page, t) => page.locator(`.cw-bar-message[data-tilstand="${t}"]`).last().waitFor();

async function enFlate(tema, sprak, bredde, hoyde, touch) {
  const navn = `${tema} ${bredde}x${hoyde}${touch ? " touch" : ""}`;
  const page = await browser.newPage({ viewport: { width: bredde, height: hoyde }, hasTouch: touch, isMobile: touch, reducedMotion: "reduce" });
  const ropt = [];
  page.on("pageerror", (e) => ropt.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") ropt.push(m.text()); });
  await page.goto(adresse(`tema=${tema}&sprak=${sprak}`), { waitUntil: "networkidle" });
  const knapp = await boks(page, ".cw-panel-knapp");
  sjekk(`${navn} the button is 44px and on the screen`, knapp.height >= 44 && knapp.right <= bredde && knapp.bottom <= hoyde, knapp);
  sjekk(`${navn} the button's text can be read`, await kontrast(page, ".cw-panel-knapp") >= 4.5, await kontrast(page, ".cw-panel-knapp"));

  await page.locator(".cw-panel-knapp").click();
  const ark = await page.locator(".cw-bar-sheet").count() === 1;
  sjekk(`${navn} ${bredde < 640 || touch ? "is a sheet" : "is a panel"}`, ark === (bredde < 640 || touch), ark);
  sjekk(`${navn} no button over the open panel`, await page.locator(".cw-panel-knapp").count() === 0, "still there");
  const flate = await boks(page, "[role=dialog]");
  sjekk(`${navn} the panel is inside the screen`, flate.left >= -1 && flate.right <= bredde + 1 && flate.top >= 0 && flate.bottom <= hoyde + 1, flate);
  const [felt, send] = [await boks(page, ".cw-bar-field"), await boks(page, ".cw-bar-send")];
  const skrift = await page.locator(".cw-bar-field").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  sjekk(`${navn} the field is 16px`, skrift >= 16, skrift);
  sjekk(`${navn} the field is level with Send`, Math.abs((felt.top + felt.bottom - send.top - send.bottom) / 2) <= 2, { felt, send });
  sjekk(`${navn} Send is 44px`, send.width >= 44 && send.height >= 44, send);
  for (const del of [".cw-panel-hilsen", ".cw-panel-bunntekst", ".cw-bar-start .cw-bar-chip"]) {
    if (await page.locator(del).count() === 0 || !(await page.locator(del).first().isVisible())) continue;
    sjekk(`${navn} ${del} can be read`, await kontrast(page, del) >= 4.5, await kontrast(page, del));
  }
  sjekk(`${navn} empty: nothing sideways`, (await sidelengs(page)).side <= 0 && (await sidelengs(page)).ut.length === 0, await sidelengs(page));

  sjekk(`${navn} empty: everything to press is 44px`, (await smaa(page)).length === 0, await smaa(page));
  // Round with Tab: a sheet keeps the focus.
  if (ark) {
    for (let i = 0; i < 9; i += 1) await page.keyboard.press("Tab");
    sjekk(`${navn} Tab stays in the sheet`, await page.evaluate(() => !!document.activeElement.closest(".cw-bar-sheet")), "left");
  }

  await sporr(page, sprak === "nb" ? "Er det ledig en helg i juni?" : "Is a weekend in June free?");
  await page.locator(".cw-bar-svar").waitFor();
  const forst = (await page.locator(".cw-bar-svar").innerText()).length;
  sjekk(`${navn} the status line of the search shows`, (await page.locator(".cw-bar-steps").innerText()).length > 3, "none");
  await sisteTilstand(page, "ferdig");
  const sist = (await page.locator(".cw-bar-svar").innerText()).length;
  sjekk(`${navn} the answer grew on the screen`, sist > forst + 40, { forst, sist });
  sjekk(`${navn} answer with a table: nothing sideways`, (await sidelengs(page)).side <= 0 && (await sidelengs(page)).ut.length === 0, await sidelengs(page));

  sjekk(`${navn} answer: everything to press is 44px`, (await smaa(page)).length === 0, await smaa(page));
  await page.keyboard.press("Escape");
  sjekk(`${navn} Esc closes`, await page.locator("[role=dialog]").count() === 0, "open");
  sjekk(`${navn} the button has the focus again`, await page.evaluate(() => document.activeElement.classList.contains("cw-panel-knapp")), "elsewhere");

  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".cw-panel-knapp").click();
  sjekk(`${navn} the conversation is there on the next page`, (await page.locator(".cw-bar-svar").innerText()).length === sist, "gone");
  sjekk(`${navn} no errors in the console`, ropt.length === 0, ropt);
  await page.close();
}

async function stoppOgBrudd() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(adresse("sprak=nb"), { waitUntil: "networkidle" });
  await page.locator(".cw-panel-knapp").click();
  await sporr(page, "Hvordan fungerer badstua?");
  await page.locator(".cw-bar-svar").waitFor();
  await page.locator(".cw-bar-send[data-stopp]").click();
  await sisteTilstand(page, "stoppet");
  await page.waitForFunction(() => window.demoLogg.avbrutt === 1, null, { timeout: 2000 }).catch(() => {});
  const logg = await page.evaluate(() => window.demoLogg);
  sjekk("Stopp lets go of the connection", logg.avbrutt === 1 && logg.sluttet === 0, logg);

  await page.goto(adresse("sprak=en&utfall=brutt"), { waitUntil: "networkidle" });
  await page.locator(".cw-panel-knapp").click();
  await sporr(page, "How does the sauna work?");
  await sisteTilstand(page, "feil");
  const tekst = await page.locator(".cw-bar-svar").innerText();
  sjekk("a broken answer keeps its text", tekst.startsWith("The sauna is by the water"), tekst);
  sjekk("a broken answer can be asked again", await page.locator(".cw-bar-error button").isVisible(), "no button");
  sjekk("everything to press under a broken answer is 44px", (await smaa(page)).length === 0, await smaa(page));
  const hendelser = await page.evaluate(() => window.demoHendelser);
  sjekk("the site is told, without what was written", JSON.stringify(hendelser) === '["apnet","spurt","feilet"]', hendelser);
  await page.locator(".cw-bar-error button").click();
  await page.keyboard.press("Escape");
  sjekk("one Esc closes after «Prøv igjen»", await page.locator("[role=dialog]").count() === 0, "open");
  await page.close();
}

async function zoomOgStille() {
  // 1280x800 at 200 % zoom. Everything that shows must also be there for a screen reader.
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await page.goto(adresse("sprak=nb"), { waitUntil: "networkidle" });
  await page.evaluate(() => dispatchEvent(new Event("pagehide")));
  const lagret = await page.evaluate(() => sessionStorage.length);
  sjekk("a visitor who asked nothing leaves nothing", lagret === 0, lagret);
  await page.locator(".cw-panel-knapp").click();
  for (const f of ["Er det ledig en helg i juni?", "Hvordan fungerer badstua?", "Hvordan kommer vi dit?"]) {
    const knapp = page.getByRole("button", { name: f });
    sjekk(`zoom: «${f}» is there for a screen reader`, await knapp.count() === 1, "hidden");
    if (await knapp.count() === 0) continue;
    await knapp.scrollIntoViewIfNeeded();
    const [b, rom] = [await knapp.boundingBox(), await boks(page, ".cw-panel-tom")];
    sjekk(`zoom: «${f}» can be scrolled to`, b.y >= rom.top - 1 && b.y + b.height <= rom.bottom + 1, { b, rom });
  }
  await page.close();
}

try {
  for (const [tema, sprak] of [["rund", "nb"], ["skarp", "en"]]) {
    for (const [b, h, touch] of [[1280, 800, false], [390, 844, true], [320, 568, true], [844, 390, true]]) {
      await enFlate(tema, sprak, b, h, touch);
    }
  }
  await stoppOgBrudd();
  await zoomOgStille();
} finally {
  await browser.close();
  await server.close();
}
console.log(feil ? `${feil} of ${sjekker} checks failed` : `ok, ${sjekker} checks`);
process.exit(feil ? 1 : 0);
