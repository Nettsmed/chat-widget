// Drives the bar in Safari on an iOS simulator with real touches and the software keyboard, and checks what only iOS
// gets wrong: focus zoom, the keyboard over the sheet, the page behind. Needs Appium on port 4723 (see
// .github/workflows/ios-safari.yml). Exit 1: a check failed. Exit 2: the simulator or Appium did, which says nothing
// about the bar.
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as vent } from "node:timers/promises";
import sharp from "sharp";
import { DriverFeil, startSafari, til } from "./appium.mjs";
import { lagRapport, maal, serverDemo } from "./side.mjs";

const UT = process.env.UT ?? "ios-safari";
const RULL = 700;
const { version } = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
/** The sheet follows the keyboard and can be dragged from 0.17.0. The version decides, so lost markup is a failure. */
const NYTT_ARK = version.localeCompare("0.17.0", "en", { numeric: true }) >= 0;
const GAMMELT = `not in ${version}: the sheet follows the keyboard and can be dragged from 0.17.0`;

const rapport = lagRapport();
const { sjekk } = rapport;
const rund = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));

let s, nr = 0;
/** The page's place on the screen: add it to a visual viewport position to get a screen position. */
let feste = { x: 0, y: 0 };

const les = () => s.side(maal);
/** The layout once it stands still: two readings alike. */
async function iRo() {
  let forrige = "";
  let m;
  await til(async () => {
    m = await les();
    const naa = JSON.stringify([m.vv, m.ark, m.felt, m.melding, m.scrollY]);
    const lik = naa === forrige;
    forrige = naa;
    return lik;
  });
  return m;
}
const paaSkjerm = (m, x, y) => [(x - m.vv.left) * m.vv.scale + feste.x, (y - m.vv.top) * m.vv.scale + feste.y];
const midt = (m, b) => paaSkjerm(m, (b.left + b.right) / 2, (b.top + b.bottom) / 2);
const trykkPaa = async (hva) => {
  const m = await iRo();
  if (!m[hva]) throw new Error(`${hva} is not on the page`);
  await s.trykk(...midt(m, m[hva]));
};
const bilde = async (navn) => {
  const fil = `${UT}/${String(++nr).padStart(2, "0")}-${navn}.png`;
  await s.bilde(fil);
  return fil;
};

/** Taps the page and reads where it landed there. */
async function finnFeste() {
  await s.side(() => addEventListener("pointerdown", (e) => { window.traff = [e.clientX, e.clientY]; }, true));
  await s.trykk(200, 300);
  const traff = await til(() => s.side(() => window.traff));
  if (!traff) throw new Error("a native tap never reached the page");
  feste = { x: 200 - traff[0], y: 300 - traff[1] };
}

const innenfor = (b, vv) => b !== null && b.top >= vv.top - 1 && b.bottom <= vv.top + vv.height + 1
  && b.left >= vv.left - 1 && b.right <= vv.left + vv.width + 1;

/** Magenta is the page: the first and last screen row (points) under the field and over the keyboard that has it. */
async function sideMellom(fil, fra, til_) {
  const { data, info } = await sharp(fil).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const skala = info.width / (await les()).layout.width;
  const rader = [];
  for (let y = Math.ceil(fra * skala); y < Math.min(info.height, til_ * skala); y += 1) {
    let treff = 0;
    for (let x = 0; x < info.width; x += 4) {
      const i = (y * info.width + x) * 3;
      if (data[i] - data[i + 1] > 90 && data[i + 2] - data[i + 1] > 90) treff += 1;
    }
    if (treff > info.width / 4 / 20) rader.push(Math.round(y / skala));
  }
  return rader.length ? [rader[0], rader.at(-1)] : null;
}

/** Everything that must hold while the keyboard is up. */
async function sjekkTastatur(naar) {
  const tast = await til(() => s.tastatur());
  const m = await iRo();
  const fil = await bilde(naar.replaceAll(" ", "-"));
  sjekk(`${naar}: the software keyboard is up`, tast !== null && tast.height > 150, rund({ tast, fokus: m.fokus }));
  sjekk(`${naar}: page scale is 1`, Math.abs(m.vv.scale - 1) < 0.01, rund({ scale: m.vv.scale, skrift: m.skrift }));
  if (!tast) return;
  if (!NYTT_ARK) return rapport.hopp(`${naar}: the sheet stands in what the keyboard leaves`, GAMMELT);
  const [hode, lukk] = [innenfor(m.hode, m.vv), innenfor(m.lukk, m.vv)];
  sjekk(`${naar}: head and ✕ are in view`, hode && lukk, rund({ hode: m.hode, lukk: m.lukk, vv: m.vv }));
  const over = (b) => innenfor(b, m.vv) && paaSkjerm(m, 0, b.bottom)[1] <= tast.y + 1;
  sjekk(`${naar}: the field is above the keyboard`, over(m.felt), rund({ felt: m.felt, vv: m.vv, tast }));
  sjekk(`${naar}: the page behind stands still`, Math.abs(m.scrollY - RULL) <= 1, { scrollY: m.scrollY, ventet: RULL });
  if (m.melding) {
    const bunn = m.melding.bottom <= m.fot.top + 1;
    sjekk(`${naar}: the last message ends above the field`, bunn && over({ ...m.melding, top: m.vv.top }),
      rund({ melding: m.melding, fot: m.fot }));
  }
  const synes = await sideMellom(fil, paaSkjerm(m, 0, m.felt.bottom)[1], tast.y);
  sjekk(`${naar}: no page between the field and the keyboard`, synes === null, { rader: synes });
}

async function sjekkLukket(naar) {
  const borte = await til(async () => !(await les()).ark, 4000);
  await til(async () => !(await s.tastatur()), 5000);
  const m = await iRo();
  await bilde(naar.replaceAll(" ", "-"));
  sjekk(`${naar}: the sheet is gone`, Boolean(borte), { borte: Boolean(borte) });
  sjekk(`${naar}: the page kept its place`, Math.abs(m.scrollY - RULL) <= 1 && Math.abs(m.vv.top) <= 1,
    rund({ scrollY: m.scrollY, ventet: RULL, vv: m.vv }));
  if (borte) sjekk(`${naar}: the pill is in view`, innenfor(m.pille, m.vv), rund({ pille: m.pille, vv: m.vv }));
}

/** One finger straight down or up from a point in the thread, in `steg` moves of `ms`. `hvil` ms still at the end. */
async function dra(fraTopp, dy, { steg, ms, hvil = 0 }) {
  const m = await iRo();
  const [x, y] = paaSkjerm(m, (m.traad.left + m.traad.right) / 2, m.traad.top + fraTopp);
  const vei = Array.from({ length: steg + 1 }, (_, i) => [x, y + (dy * i) / steg, i ? ms : 0]);
  await s.finger(hvil ? [...vei, [x, y + dy, hvil]] : vei);
}

async function sporr(tekst) {
  const for_ = (await les()).ferdige;
  await s.skriv(tekst);
  if (for_ === 0) await sjekkTastatur("while typing");
  await s.trykk(...await s.sendTast());
  if (!await til(async () => (await les()).ferdige > for_, 60_000)) throw new Error(`no answer to «${tekst}»`);
}

const RYKK = { steg: 5, ms: 16 };
const SAKTE = { steg: 30, ms: 50, hvil: 300 };

/** Scrolls the thread with the finger until it stands at its top. */
async function tilToppen() {
  for (let i = 0; i < 12 && (await iRo()).rull.top > 0; i += 1) await dra(20, 120, { steg: 8, ms: 25 });
}

async function sjekkRulling() {
  const nede = await iRo();
  await dra(20, 120, { steg: 12, ms: 30, hvil: 200 });
  const opp = await iRo();
  sjekk("finger down in a scrolled thread scrolls it, the sheet stays",
    opp.ark !== null && opp.rull.top < nede.rull.top - 40, rund({ for: nede.rull, etter: opp.rull, ark: opp.ark }));
  await tilToppen();
  const topp = await iRo();
  await dra(140, -110, { steg: 12, ms: 30, hvil: 200 });
  const ned = await iRo();
  sjekk("finger up from the top scrolls the thread, the sheet stays",
    ned.ark !== null && topp.rull.top <= 0 && ned.rull.top > 40,
    rund({ for: topp.rull, etter: ned.rull, ark: ned.ark }));
  await tilToppen();
}

const STEG = [
  ["the pill opens the sheet", async () => {
    await bilde("page");
    await trykkPaa("pille");
    await sjekkTastatur("after the pill tap");
    await trykkPaa("felt");
    await sjekkTastatur("after a tap in the field");
  }],
  ["two long answers", async () => {
    await sporr("Hva er neste steg");
    await sporr("Hva gjenstaar etter det");
    await sjekkTastatur("after the answers");
  }],
  ["scrolling the thread", async () => {
    if (!NYTT_ARK) return rapport.hopp("the thread scrolls under the finger", GAMMELT);
    await sjekkRulling();
  }],
  ["a slow drag", async () => {
    if (!NYTT_ARK) return rapport.hopp("a slow drag hides the sheet", GAMMELT);
    await Promise.all([dra(30, 200, SAKTE), vent(1500).then(() => bilde("during-the-slow-drag"))]);
    await sjekkLukket("after a slow drag");
  }],
  ["the pill tap again, and a flick", async () => {
    if (!NYTT_ARK) return rapport.hopp("a flick hides the sheet", GAMMELT);
    await trykkPaa("pille");
    await sjekkTastatur("after the second pill tap");
    await tilToppen();
    await dra(30, 80, RYKK); // shorter than the 96 px a slow drag needs
    await sjekkLukket("after a flick");
  }],
  ["✕", async () => {
    if (!NYTT_ARK) return rapport.hopp("✕ closes the sheet", GAMMELT);
    if (!(await les()).ark) await trykkPaa("pille");
    await til(() => s.tastatur());
    await trykkPaa("lukk");
    await sjekkLukket("after ✕");
  }],
];

async function kjor(base) {
  await s.apne(`${base}?scenario=lang`);
  if (!await til(async () => (await les()).pille)) throw new Error("the demo never showed the pill");
  await s.side((y) => scrollTo(0, y), RULL);
  await vent(3000); // Safari's tip comes a moment after the page
  console.log(`Closed ${await s.lukkTips()} Safari tips`);
  await finnFeste();
  for (const [navn, steg] of STEG) {
    console.log(`\n# ${navn}`);
    await steg().catch(async (feil) => {
      if (feil instanceof DriverFeil) throw feil;
      sjekk(`${navn}: could be driven to the end`, false, feil.message.slice(0, 300));
      const fil = await bilde(`stuck-${navn.replaceAll(/[^a-z]+/g, "-")}`);
      await writeFile(fil.replace(".png", ".xml"), await s.kilde());
    });
  }
}

await mkdir(UT, { recursive: true });
const demo = await serverDemo(5183);
try {
  s = await startSafari({ enhet: process.env.ENHET ?? "iPhone 17", ios: process.env.IOS, wda: process.env.WDA });
  await kjor(demo.url);
} catch (feil) {
  console.error(`::error::The simulator or Appium failed, not a check: ${feil.message}`);
  process.exitCode = 2;
} finally {
  const tittel = `## ${s?.versjon ?? "no simulator"}, bar ${version}`;
  await writeFile(`${UT}/checks.json`, JSON.stringify({ tittel, rader: rapport.rader }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${tittel}\n\n${rapport.tabell()}\n`);
  }
  await s?.slutt().catch(() => {});
  await demo.lukk();
}
if (!process.exitCode && rapport.feilet()) process.exitCode = 1;
