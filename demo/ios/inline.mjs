// Throwaway: drives demo/inline.html in Safari on an iOS simulator with native touches.
import { mkdir, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as vent } from "node:timers/promises";
import { build, preview } from "vite";
import { startSafari, til } from "./appium.mjs";
import { lagRapport } from "./side.mjs";

const UT = process.env.UT;
const root = fileURLToPath(new URL("..", import.meta.url));
const rapport = lagRapport();
const { sjekk } = rapport;
let s, nr = 0, runde = "", feste = { x: 0, y: 0 };
const r1 = (o) => JSON.parse(JSON.stringify(o ?? null, (_, v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v)));

function maal() {
  const vv = visualViewport;
  // iOS 27 at times counts from the layout and not from what shows; everything here is from what shows.
  const o = Math.max(0, vv.pageTop + document.documentElement.getBoundingClientRect().top);
  const b = (el) => { if (!el || el.hidden) return null; const { left, top, right, bottom } = el.getBoundingClientRect(); return { left, top: top - o, right, bottom: bottom - o }; };
  const q = (v) => b(document.querySelector(v));
  const knapp = {};
  for (const k of document.querySelectorAll(".cw-inline button")) knapp[(k.getAttribute("aria-label") ?? k.textContent).trim()] = b(k);
  const valg = getSelection();
  const h = CSS.highlights.get("ai-markert");
  return {
    vv: { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height, origo: o, scale: vv.scale, side: vv.pageTop, html: document.documentElement.getBoundingClientRect().top }, innerHeight, scrollY, maks: document.documentElement.scrollHeight - innerHeight,
    pille: q(".cw-inline-pille"), kort: q(".cw-inline-kort"), felt: q(".cw-inline-felt"), linje: q(".cw-inline-linje"), knapp,
    fase: document.querySelector(".cw-inline-kort")?.dataset.fase ?? null,
    valgt: valg.toString(), valgtBoks: valg.rangeCount ? b(valg.getRangeAt(0)) : null,
    markert: h ? [...h].map(String).join("|") : null, markertBoks: h ? b([...h][0]) : null,
    fokus: document.activeElement?.className ?? null, tekst: document.querySelector(".demo-dok").innerText,
  };
}
const les = () => s.side(maal);
async function iRo() {
  let forrige = "", m;
  await til(async () => { m = await les(); const n = JSON.stringify(m); const lik = n === forrige; forrige = n; return lik; });
  return m;
}
const punkt = (m, b) => [((b.left + b.right) / 2 - m.vv.left) * m.vv.scale + feste.x, ((b.top + b.bottom) / 2) * m.vv.scale + feste.y];
const bilde = async (navn) => { await s.bilde(`${UT}/${runde}-${String(++nr).padStart(2, "0")}-${navn}.png`); };
const trykk = async (navn) => {
  const m = await iRo();
  const b = navn === "pille" || navn === "felt" ? m[navn] : m.knapp[navn];
  if (!b) throw new Error(`«${navn}» is not on the page: ${Object.keys(m.knapp)}`);
  await s.trykk(...punkt(m, b));
};
/** Above the keyboard if it is up, and inside what the visual viewport shows. */
const synlig = (m, b, tast) => !!b && b.top >= -1 && b.bottom <= m.vv.height + 1
  && b.left >= m.vv.left - 1 && b.right <= m.vv.left + m.vv.width + 1
  && (!tast || b.bottom * m.vv.scale + feste.y <= tast.y + 1);

const ordBoks = (o) => s.side((ord) => {
  const w = document.createTreeWalker(document.querySelector("#mal"), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const i = n.data.indexOf(ord);
    if (i < 0) continue;
    const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + ord.length);
    const { left, top, right, bottom } = r.getClientRects()[0]; const o = Math.max(0, visualViewport.pageTop + document.documentElement.getBoundingClientRect().top); return { left, top: top - o, right, bottom: bottom - o };
  }
  return null;
}, o);

async function sjekkFelt(naar, bilder) {
  const tast = await til(() => s.tastatur(), 8000);
  await vent(700);
  const m = await iRo();
  await bilde(bilder);
  const send = m.knapp.Send;
  console.log(naar, JSON.stringify(r1({ vv: m.vv, innerHeight: m.innerHeight, scrollY: m.scrollY, kort: m.kort })));
  sjekk(`${runde} ${naar}: keyboard is up`, !!tast && tast.height > 150, r1({ tast, fokus: m.fokus }));
  sjekk(`${runde} ${naar}: no zoom`, Math.abs(m.vv.scale - 1) < 0.01, m.vv.scale);
  sjekk(`${runde} ${naar}: field and «Send» above the keyboard`, synlig(m, m.felt, tast) && synlig(m, send, tast),
    r1({ felt: m.felt, send, vv: m.vv, tast }));
  if (m.kort && m.kort.bottom - m.kort.top > m.vv.height - 24) rapport.hopp(`${runde} ${naar}: whole card in view`, "taller than what the keyboard leaves");
  else sjekk(`${runde} ${naar}: whole card in view`, synlig(m, m.kort, tast), r1({ kort: m.kort, innerHeight: m.innerHeight, scrollY: m.scrollY }));
  sjekk(`${runde} ${naar}: text still marked`, !!m.markert, { markert: m.markert, synlig: synlig(m, m.markertBoks, tast) });
}
async function skriv(etikett, tekst) {
  const m = await iRo();
  if (!await s.skrivI(etikett, tekst)) throw new Error("no native field " + etikett);
  const etter = await til(async () => { const n = await les(); return n.knapp.Send ? n : null; }, 3000);
  console.log("typed; scale", etter?.vv.scale, "from", m.vv.scale);
}

async function marker(ord, fokusert) {
  let maate = "long press";
  const m = await iRo();
  const p = punkt(m, await ordBoks(ord));
  if (fokusert) { await s.trykk(...p); await til(() => s.tastatur(), 8000); await vent(800); await bilde("caret-in-text"); }
  const n = await iRo();
  const q = punkt(n, await ordBoks(ord));
  await s.finger([[...q, 0], [...q, 900]]);
  await bilde("right-after-long-press");
  await vent(900);
  if (!(await les()).valgt) {
    maate = "double tap";
    await bilde("after-long-press-without-selection");
    await vent(600);
    const k = await iRo(); const d = punkt(k, await ordBoks(ord));
    await s.dobbel(...d); await vent(900);
  }
  return maate;
}

async function lop(navn, base, { padding, fokusert, sc = "normal", side }) {
  runde = navn; nr = 0;
  await s.snu(side ? "LANDSCAPE" : "PORTRAIT").catch((f) => console.log("orientation", f.message)); await vent(1500);
  await s.apne(`${base}inline.html?scenario=${sc}`);
  if (!await til(() => s.side(() => !!document.querySelector("#mal")))) throw new Error("no demo");
  await s.side((px) => { if (px) document.querySelector(".demo-inline main").style.paddingTop = (px < 0 ? innerHeight + px : px) + "px"; }, padding);
  await s.side(() => { window.rullLogg = []; const o = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (a) { const f = scrollY; o.call(this, a); window.rullLogg.push([Math.round(performance.now()), a.block, f, scrollY, Math.round(this.getBoundingClientRect().bottom)]); }; });
  await vent(3000); console.log("tips", await s.lukkTips());
  await s.side(() => { window.traff = null; addEventListener("pointerdown", (e) => { window.traff = [e.clientX, e.clientY]; }, true); });
  let traff = null;
  for (let i = 0; i < 5 && !traff; i += 1) { await s.trykk(200, 300); traff = await til(() => s.side(() => window.traff), 8000); }
  if (!traff) throw new Error("a native tap never reached the page");
  feste = { x: 200 - traff[0], y: 300 - traff[1] };
  await s.side(() => { document.activeElement.blur(); getSelection().removeAllRanges(); });
  await til(async () => !(await s.tastatur()), 5000); await vent(800);

  const maate = await marker("meartert", fokusert);
  let tast = await s.tastatur();
  let m = await iRo();
  await bilde("selection");
  const meny = await s.meny();
  sjekk(`${navn} selection by ${maate}`, !!m.valgt, { valgt: m.valgt });
  sjekk(`${navn} pill is in view`, synlig(m, m.pille, tast), r1({ pille: m.pille, valgt: m.valgtBoks, vv: m.vv, tast, feste }));
  if (m.pille) {
    const [px, py] = punkt(m, m.pille);
    const h = (m.pille.bottom - m.pille.top) / 2, w = (m.pille.right - m.pille.left) / 2;
    const dekket = meny.filter((k) => k.x < px + w && k.x + k.width > px - w && k.y < py + h && k.y + k.height > py - h);
    if (!meny.length) { rapport.hopp(`${navn} iOS callout`, "no callout showed"); await writeFile(`${UT}/${navn}-nomenu.xml`, await s.kilde()); }
    else sjekk(`${navn} iOS callout does not cover the pill`, dekket.length === 0, r1({ pille: { px, py, w, h }, meny }));
  }
  const y0 = m.scrollY, t0 = m.tekst, valgt = m.valgt;
  await s.side(() => {
    window.hendelser = []; window.spor = [];
    for (const t of ["pointerdown", "touchstart", "touchend", "pointercancel", "click", "focusout"]) addEventListener(t, (e) => { const p = e.changedTouches?.[0] ?? e; window.hendelser.push([t, Math.round(e.timeStamp), Math.round(p.clientX ?? -1), Math.round(p.clientY ?? -1), (e.target.className ?? "") + "|" + (e.target.textContent ?? "").slice(0, 12)]); }, true);
    const send = () => Math.round([...document.querySelectorAll(".cw-inline-kort button")].find((b) => b.textContent === "Send")?.getBoundingClientRect().bottom ?? -1);
    for (const [m, t] of [[document, "input"], [document, "scroll"], [visualViewport, "scroll"], [visualViewport, "resize"]]) m.addEventListener(t, () => window.spor.push([t, Math.round(performance.now()), Math.round(scrollY), Math.round(visualViewport.offsetTop), Math.round(visualViewport.height), send()]), true);
  });
  await trykk("pille");
  sjekk(`${navn} the pill opens the card`, !!await til(async () => (await les()).kort, 4000), { fase: (await les()).fase, h: await s.side(() => window.hendelser) });
  await vent(900); tast = await s.tastatur(); m = await iRo();
  await bilde("card-open");
  sjekk(`${navn} text is visibly marked`, m.markert?.replace(/\s/g, "") === valgt.replace(/\s/g, "") && synlig(m, m.markertBoks, tast), r1({ markert: m.markert, boks: m.markertBoks }));
  sjekk(`${navn} card in view when opened`, synlig(m, m.kort, tast), r1({ kort: m.kort, vv: m.vv, tast, scroll: [y0, m.scrollY] }));

  { // drag the page beside the card: the list must stand
    const topp = (m.kort.top - m.vv.top * 0) + feste.y;
    if (topp > 150) {
      await s.finger([[200, topp - 20, 0], [200, topp - 70, 300]]); await vent(900);
      sjekk(`${navn} dragging the page keeps the card`, (await les()).fase === "liste", (await les()).fase);
    }
  }
  await trykk("felt");
  await sjekkFelt("list field", "field-keyboard");
  await skriv("Hva skal AI", "skriv kortere");
  await vent(400); await bilde("typed");
  await trykk("Send");
  if (!await til(async () => (await les()).fase === "ferdig", 40000)) throw new Error("never finished");
  await vent(1200); tast = await s.tastatur(); m = await iRo(); await bilde("suggestion");
  sjekk(`${navn} suggestion buttons in view and above the keyboard`,
    ["Godta", "Forkast", "Prøv igjen", "Sett inn under", "Be om endring"].every((k) => synlig(m, m.knapp[k], tast)),
    r1({ knapp: m.knapp, vv: m.vv, tast }));
  if (process.env.DIAG) {
    const d = async (f) => { await s.side(f); await vent(600); return s.side(() => ({ y: scrollY, sh: document.documentElement.scrollHeight, bsh: document.body.scrollHeight, ih: innerHeight, ch: document.documentElement.clientHeight, kort: document.querySelector(".cw-inline-kort").getBoundingClientRect().bottom, logg: window.rullLogg?.splice(0).slice(-5) })); };
    for (const f of [() => 0, () => document.querySelector(".cw-inline-kort").scrollIntoView({ block: "nearest" }), () => document.querySelector(".cw-inline-kort").scrollIntoView({ block: "end" }), () => scrollTo(0, 9999)]) console.log("DIAG", String(f), JSON.stringify(await d(f)));
    await bilde("diag");
  }
  await trykk("Be om endring");
  await sjekkFelt("ask field", "ask-keyboard");
  await s.side(() => { window.spor.splice(0); });
  await skriv("Hva skal endres", "enda kortere");
  await vent(400); m = await iRo(); await bilde("ask-typed");
  sjekk(`${navn} typed: «Send» clear of Safari's bar`, !!m.knapp.Send && m.knapp.Send.bottom <= m.vv.height - 8, { ...r1({ send: m.knapp.Send, vv: m.vv }), spor: await s.side(() => window.spor) });
  await s.side(() => { window.hendelser.splice(0); });
  const sendBoks = r1({ send: m.knapp.Send, vv: m.vv });
  await trykk("Send");
  sjekk(`${navn} the ask was sent`, !!await til(async () => !(await les()).felt, 4000), { sendBoks, h: await s.side(() => window.hendelser) }); await vent(300);
  if (!await til(async () => (await les()).fase === "ferdig", 150000)) throw new Error("never finished again");
  await vent(1200); m = await iRo(); await bilde("second-suggestion");
  const y1 = m.scrollY; const boks1 = m.markertBoks;
  await trykk("Godta");
  m = await til(async () => { const n = await les(); return n.linje ? n : null; }, 4000) ?? await les(); await bilde("accepted");
  sjekk(`${navn} Godta wrote`, m.tekst !== t0 && !m.kort, m.tekst.slice(60, 260));
  sjekk(`${navn} Godta: page did not jump`, Math.abs(m.scrollY - Math.min(y1, m.maks)) <= 1, { for: y1, etter: m.scrollY, maks: m.maks, boks1: r1(boks1) });
  sjekk(`${navn} undo line in view`, synlig(m, m.linje, null), r1({ linje: m.linje, vv: m.vv }));
  m = await les();
  if (!m.knapp.Angre) { rapport.hopp(`${navn} Angre`, "the 8 s passed before the slow driver got there"); return; }
  await s.trykk(...punkt(m, m.knapp.Angre)); await vent(700); m = await iRo(); await bilde("undone");
  sjekk(`${navn} Angre restored`, m.tekst === t0, m.tekst === t0);
  sjekk(`${navn} Angre: page did not jump`, Math.abs(m.scrollY - Math.min(y1, m.maks)) <= 1 && m.vv.scale === 1, { for: y1, etter: m.scrollY, maks: m.maks });
}

const outDir = await mkdtemp(join(tmpdir(), "inline-"));
await build({ root, logLevel: "error", build: { outDir, emptyOutDir: true, rollupOptions: { input: join(root, "inline.html") } } });
const server = await preview({ root, logLevel: "error", build: { outDir }, preview: { host: "127.0.0.1", port: 5183, strictPort: true } });
await mkdir(UT, { recursive: true });
try {
  s = await startSafari({ enhet: process.env.ENHET, ios: process.env.IOS, wda: process.env.WDA });
  const LOP = [["high", { padding: 0 }], ["low", { padding: -290 }], ["editing", { padding: 160, fokusert: true }], ["long", { padding: 0, sc: "lang" }], ["longlow", { padding: -290, sc: "lang" }], ["editing2", { padding: 160, fokusert: true }], ["editing3", { padding: 160, fokusert: true }], ["editing4", { padding: 160, fokusert: true }]].filter(([n]) => !process.env.BARE || process.env.BARE.split(" ").includes(n));
  // A cold simulator takes seconds per gesture, and a tap becomes a long press. Work it warm first.
  await s.apne("http://127.0.0.1:5183/inline.html"); await vent(20000);
  for (let i = 0, rask = 0; i < 40 && rask < 4; i += 1) {
    const t = Date.now(); await s.trykk(200, 120); await s.tastatur(); await s.side(() => 1); const ms = Date.now() - t;
    console.log("warm-up", ms); rask = ms < 6000 ? rask + 1 : 0;
  }
  for (const [navn, valg] of LOP) {
    console.log("\n# " + navn);
    try { await lop(navn, "http://127.0.0.1:5183/", valg); } catch (f) {
      sjekk(`${navn} driven to the end`, false, String(f.message).slice(0, 300));
      await bilde("stuck").catch(() => {}); await writeFile(`${UT}/${navn}-stuck.xml`, await s.kilde().catch(() => ""));
    }
  }
} catch (f) { console.error("::error::simulator: " + f.message); process.exitCode = 2; } finally {
  await writeFile(`${UT}/checks.json`, JSON.stringify({ enhet: s?.versjon, rader: rapport.rader }, null, 1));
  await s?.slutt().catch(() => {}); await server.close();
}
if (!process.exitCode && rapport.feilet()) process.exitCode = 1;
