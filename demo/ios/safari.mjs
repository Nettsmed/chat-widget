// Drives the bar in Safari on an iOS simulator with real touches and the software keyboard, and checks what only iOS
// gets wrong: focus zoom, the keyboard over the sheet, the page behind. Needs Appium on port 4723 (see
// .github/workflows/ios-safari.yml). Exit 1: a check failed. Exit 2: no check failed, but the simulator or Appium did,
// so the run says nothing about the bar.
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as vent } from "node:timers/promises";
import sharp from "sharp";
import { DriverFeil, startSafari, til } from "./appium.mjs";
import { lagRapport, noterHendelser, maal, serverDemo } from "./side.mjs";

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
/** Where the page and its fixed strip stood on the screen before the sheet opened. */
let start;
/** What VoiceOver calls the bar's parts: XCUITest finds them on the screen by it. */
const NAVN = { pille: "Skriv eller spør", lukk: "Lukk", felt: "Kommando eller spørsmål" };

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
/**
 * Page positions as screen positions, tied to one part both sides can see. iOS moves the layout viewport under the
 * keyboard and reports `visualViewport.offsetTop` late, so adding that up points at the wrong place.
 */
async function festet(hva) {
  const m = await iRo();
  const r = await s.ramme(NAVN[hva]);
  if (!m[hva] || !r) throw new Error(`${hva} is not on the screen`);
  return { m, r, y: (sideY) => r.y + (sideY - m[hva].top) * m.vv.scale };
}
const sted = ({ m, y }) => ({ side: y(m.side.top), fast: y(m.fast.top), scrollY: m.scrollY });
/** The page and its fixed strip stand where they did on the screen, however the sheet holds them there. */
function sjekkSted(naar, naa) {
  const lik = Math.abs(naa.side - start.side) <= 1 && Math.abs(naa.fast - start.fast) <= 1;
  sjekk(`${naar}: the page behind stands still`, lik, rund({ naa, for: start }));
}
/** A page that jumps and is put back looks right once it rests, so this asks where it has been since the last check. */
async function sjekkHopp(naar) {
  const rullet = await s.side(() => window.logg.rullet.splice(0));
  const hopp = Math.max(0, ...rullet.map((y) => Math.abs(y - start.scrollY)));
  sjekk(`${naar}: the page did not jump on the way`, hopp <= 1, { hopp, rullet: rullet.slice(-8), for: start.scrollY });
}
const trykkPaa = async (hva) => {
  const { r } = await festet(hva);
  await s.trykk(r.x + r.width / 2, r.y + r.height / 2);
};
const knapp = async (navn) => {
  const r = await s.ramme(navn);
  if (!r) throw new Error(`Safari shows no «${navn}»`);
  return [r.x + r.width / 2, r.y + r.height / 2];
};
const bilde = async (navn) => {
  const fil = `${UT}/${String(++nr).padStart(2, "0")}-${navn}.png`;
  await s.bilde(fil);
  return fil;
};

const innenfor = (b, vv) => b !== null && b.top >= vv.top - 1 && b.bottom <= vv.top + vv.height + 1
  && b.left >= vv.left - 1 && b.right <= vv.left + vv.width + 1;

/**
 * Magenta is the page. Screen rows (points, first and last) from `fra` to `til_` that show it: across the screen, and
 * along its two edges, where one pixel is enough.
 */
async function sideMellom(fil, fra, til_, bredde) {
  const { data, info } = await sharp(fil).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const skala = info.width / bredde;
  const magenta = (x, y) => {
    const i = (y * info.width + x) * 3;
    return data[i] - data[i + 1] > 90 && data[i + 2] - data[i + 1] > 90;
  };
  const [tvers, kant] = [[], []];
  for (let y = Math.ceil(fra * skala); y < Math.min(info.height, til_ * skala); y += 1) {
    let treff = 0;
    for (let x = 0; x < info.width; x += 4) treff += magenta(x, y) ? 1 : 0;
    if (treff > info.width / 4 / 20) tvers.push(Math.round(y / skala));
    else if (magenta(0, y) || magenta(info.width - 1, y)) kant.push(Math.round(y / skala));
  }
  const spenn = (rader) => (rader.length ? [rader[0], rader.at(-1)] : null);
  return { tvers: spenn(tvers), kant: spenn(kant) };
}

/** Everything that must hold while the keyboard is up. Positions are on the screen, as XCUITest sees them. */
async function sjekkTastatur(naar, avFinger = true) {
  const tast = await til(() => s.tastatur(), 60_000); // a slow simulator uses many seconds on one look
  const m = await iRo();
  const fil = await bilde(naar.replaceAll(" ", "-"));
  const logg = await s.side(() => window.logg);
  sjekk(`${naar}: the software keyboard is up`, tast !== null && tast.height > 150,
    rund({ tast, fokus: m.fokus, ...(tast ? {} : { finger: logg.finger, klikk: logg.klikk }) }));
  sjekk(`${naar}: page scale is 1`, Math.abs(m.vv.scale - 1) < 0.01, rund({ scale: m.vv.scale, skrift: m.skrift }));
  if (!tast) return;
  if (!NYTT_ARK) return rapport.hopp(`${naar}: the sheet stands in what the keyboard leaves`, GAMMELT);
  if (avFinger) await sjekkHopp(naar);
  else {
    const rullet = await s.side(() => window.logg.rullet.splice(0)); // or the next check would answer for it
    rapport.hopp(`${naar}: the page did not jump on the way`, `XCUITest moves the keyboard, no finger: ${rullet}`);
  }
  const feste = await festet("lukk");
  const { r: lukk, y } = feste;
  const felt = await s.ramme(NAVN.felt);
  console.log(`STRIP ${naar}: ${Math.round(tast.dekker - y(m.fot.bottom))} px, keys ${tast.y}, vv ${m.vv.height}`);
  const hode = { top: y(m.hode.top), bottom: y(m.hode.bottom) };
  const synlig = hode.top >= start.fast && hode.bottom < tast.dekker
    && lukk.x >= 0 && lukk.x + lukk.width <= tast.width;
  sjekk(`${naar}: head and ✕ are in view`, synlig, rund({ hode, lukk }));
  const bunn = felt && felt.y + felt.height;
  sjekk(`${naar}: the field is above the keyboard and Safari's bars`,
    bunn !== null && felt.y > hode.bottom && bunn <= tast.dekker,
    rund({ felt, dekker: tast.dekker, vv: [m.vv.height, m.vv.top], hoyder: logg.hoyder }));
  sjekkSted(naar, sted(feste));
  if (m.melding) {
    const over = m.melding.bottom <= m.fot.top + 1 && y(m.fot.top) < tast.dekker;
    sjekk(`${naar}: the last message ends above the field`, over,
      rund({ melding: y(m.melding.bottom), fot: y(m.fot.top), dekker: tast.dekker }));
  }
  const { tvers, kant } = await sideMellom(fil, bunn, tast.y, tast.width);
  sjekk(`${naar}: no page between the field and the keyboard`, tvers === null, { rader: tvers });
  sjekk(`${naar}: no strip of page along the sheet's edges`, kant === null, { rader: kant });
}

async function sjekkLukket(naar) {
  const borte = await til(async () => !(await les()).ark, 4000);
  await til(async () => !(await s.tastatur()), 5000);
  const m = await iRo();
  await bilde(naar.replaceAll(" ", "-"));
  sjekk(`${naar}: the sheet is gone`, Boolean(borte), { borte: Boolean(borte) });
  if (!borte) return;
  sjekkSted(naar, sted(await festet("pille")));
  sjekk(`${naar}: the page is scrolled as before`, Math.abs(m.scrollY - start.scrollY) <= 1,
    { scrollY: m.scrollY, for: start.scrollY });
  sjekk(`${naar}: the pill is in view`, innenfor(m.pille, m.vv), rund({ pille: m.pille, vv: m.vv }));
}

/** One finger straight down or up from a point in the thread, in `steg` moves of `ms`. `hvil` ms still at the end. */
async function dra(fraTopp, dy, { steg, ms, hvil = 0 }) {
  const { m, y: paaSkjerm } = await festet("lukk");
  const [x, y] = [(m.traad.left + m.traad.right) / 2, paaSkjerm(m.traad.top + fraTopp)];
  const vei = Array.from({ length: steg + 1 }, (_, i) => [x, y + (dy * i) / steg, i ? ms : 0]);
  await s.finger(hvil ? [...vei, [x, y + dy, hvil]] : vei);
}

/** A flick down from a point in the thread. It counts only if the page saw it as one: long enough, and quick. */
async function rykk(fraTopp, dy) {
  const { m, y } = await festet("lukk");
  const fra = [(m.traad.left + m.traad.right) / 2, y(m.traad.top + fraTopp)];
  await s.rykk(fra, [fra[0], fra[1] + dy], 1500);
  const { finger } = await s.side(() => window.logg);
  const [forste, siste] = [finger[0], finger.at(-1)];
  console.log(`     the flick as the page saw it: ${JSON.stringify(finger)}`);
  if (siste[1] - forste[1] < 20) throw new Error(`the flick took ${siste[1] - forste[1]} ms: not a finger`);
}

/** Taps the question in on the software keyboard, key by key, and sends it with the keyboard's own send key. */
async function sporr(tekst, etterHver = async () => {}) {
  const for_ = (await les()).ferdige;
  for (const [i, bokstav] of [...tekst].entries()) {
    await s.trykk(...await s.tast(bokstav));
    await etterHver(i + 1);
  }
  await s.trykk(...await s.tast("send"));
  if (await til(async () => (await les()).ferdige > for_, 60_000)) return;
  throw new Error(`no answer to «${tekst}», last keydown ${JSON.stringify(await s.side(() => window.logg.taster))}`);
}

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
  const hoyde = topp.traad.bottom - topp.traad.top; // from inside the thread, however short the sheet is
  await dra(hoyde - 15, 30 - hoyde, { steg: 12, ms: 30, hvil: 200 });
  const ned = await iRo();
  sjekk("finger up from the top scrolls the thread, the sheet stays",
    ned.ark !== null && topp.rull.top <= 0 && ned.rull.top > 40,
    rund({ for: topp.rull, etter: ned.rull, ark: ned.ark }));
  await tilToppen();
}

/** The everyday way to make iOS scroll to the field: ✓ on Safari's bar, then a tap in the field again. */
async function tastaturNedOgOpp(hvor) {
  const hoyde = (await les()).vv.height;
  await s.trykk(...await knapp("Done"));
  const nede = await til(async () => (await les()).vv.height > hoyde + 100, 30_000);
  if (!nede) throw new Error("✓ did not take the keyboard down");
  await trykkPaa("felt");
  await sjekkTastatur(`${hvor}keyboard up again`);
  await s.trykk(...await s.tast("h"));
  await sjekkTastatur(`${hvor}keyboard up again, one key`);
}

/** The first tap on the pill after a load. If it is lost, that is a red check, and a second tap lets the run go on. */
async function forsteTrykk(hvor) {
  await trykkPaa("pille");
  const apnet = await til(async () => (await les()).ark, 5000);
  const { finger, klikk } = await s.side(() => window.logg);
  sjekk(`${hvor}: the first tap opens the sheet`, Boolean(apnet), { finger, klikk });
  if (!apnet) await trykkPaa("pille");
}

/** Runs in the page: every size it is told or can read, frame by frame, and what the bar did with it. */
function opptaker() {
  const o = window.opptak = [];
  const vv = window.visualViewport;
  const merk = (hva) => {
    const f = document.querySelector(".cw-bar-field"), a = document.querySelector(".cw-bar-sheet");
    const r = [hva, Math.round(vv.height), Math.round(vv.offsetTop), innerWidth, innerHeight, Math.round(scrollY),
      a && Math.round(a.getBoundingClientRect().height), a?.dataset.lav ?? null, document.activeElement === f];
    if (hva !== "frame" || JSON.stringify(o.at(-1)?.slice(2)) !== JSON.stringify(r.slice(1))) {
      o.push([Math.round(performance.now()), ...r]);
    }
  };
  for (const n of ["resize", "scroll"]) window.addEventListener(n, () => merk(n));
  vv.addEventListener("resize", () => merk("vv"));
  vv.addEventListener("scroll", () => merk("vvscroll"));
  const runde = () => { merk("frame"); requestAnimationFrame(runde); };
  runde();
}
const tekst = () => s.side(() => document.querySelector(".cw-bar-field")?.value);
async function snu(vei) {
  await s.side(() => window.opptak.splice(0));
  await s.roter(vei);
  await vent(4000);
  console.log(`VV ${vei} [ms, what, vv.height, vv.top, innerWidth, innerHeight, scrollY, sheet, lav, focus]`,
    JSON.stringify(await s.side(() => window.opptak)));
}
/** What the browser says is visible is what is visible: nothing is left of a keyboard that is gone. */
async function sjekkAerlig(naar) {
  const v = await s.side(() => [visualViewport.height, visualViewport.offsetTop, innerHeight].map(Math.round));
  sjekk(`${naar}: the visible height is honest`, Math.abs(v[0] - v[2]) <= 2 && v[1] === 0, { v });
}
async function sjekkLiggende(naar) {
  const tast = await til(() => s.tastatur(), 30_000);
  const m = await iRo();
  const raa = await bilde(naar.replaceAll(" ", "-"));
  sjekk(`${naar}: the software keyboard is up, the sheet open, the field in focus`,
    tast !== null && m.ark !== null && m.fokus, rund({ tast, ark: m.ark, fokus: m.fokus, vv: m.vv, layout: m.layout }));
  if (!tast || !m.ark) return;
  const { y } = await festet("felt");
  const felt = await s.ramme(NAVN.felt), send = await s.ramme("Send");
  sjekk(`${naar}: field and Send are above the keyboard and on the screen`, felt.y >= 0 && send !== null
    && felt.y + felt.height <= tast.dekker && send.y >= 0 && send.y + send.height <= tast.dekker
    && send.x + send.width <= m.layout.width, rund({ felt, send, tast, arkTopp: y(m.ark.top), fotBunn: y(m.fot.bottom) }));
  const fil = raa.replace(".png", "-r.png");
  const { width, height } = await sharp(raa).metadata();
  await sharp(raa).rotate(width < height ? 270 : 0).toFile(fil);
  const { tvers, kant } = await sideMellom(fil, felt.y + felt.height, tast.y, tast.width);
  sjekk(`${naar}: no page between the field and the keyboard`, tvers === null && kant === null, { tvers, kant });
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
    await sporr("hva", (n) => sjekkTastatur(`after key ${n}`));
    await sporr("mer");
    await sjekkTastatur("after the answers");
  }],
  ["the keyboard goes down and up again", async () => {
    await tastaturNedOgOpp("");
    await s.settInn("ei igjen");
    await sjekkTastatur("after text put in at once", false);
  }],
  ["iOS leaves its own bar out of the height", async () => {
    const meld = (px) => s.side((d) => {
      const vv = window.visualViewport;
      delete vv.height;
      const h = vv.height + d;
      if (d) Object.defineProperty(vv, "height", { get: () => h, configurable: true });
      vv.dispatchEvent(new Event("resize"));
    }, px);
    await meld(100);
    await vent(500);
    await sjekkTastatur("told 100 px too much");
    await s.trykk(...await s.tast("h"));
    await sjekkTastatur("told 100 px too much, one key");
    await meld(0);
    await sjekkTastatur("told the right height again");
  }],
  ["the emoji keyboard and back", async () => {
    await s.trykk(...await s.tast("Emoji"));
    await vent(1500);
    console.log("EMOJI buttons", JSON.stringify(await s.knappenavn()));
    await sjekkTastatur("emoji keyboard");
    console.log("EMOJI vv", JSON.stringify((await les()).vv), JSON.stringify((await s.side(() => window.logg)).hoyder));
    let tilbake = null;
    for (const navn of ["ABC", "Next keyboard", "letters", "Emoji"]) tilbake ??= await s.tast(navn).catch(() => null);
    if (!tilbake) throw new Error("no way back from the emoji keyboard");
    await s.trykk(...tilbake);
    await vent(1500);
    await sjekkTastatur("letters again");
    await s.side(() => {
      const vv = window.visualViewport;
      const h = vv.height + 100;
      Object.defineProperty(vv, "height", { get: () => h, configurable: true });
      vv.dispatchEvent(new Event("resize"));
    });
    await vent(500);
    await sjekkTastatur("letters again, then 100 px too much");
    await s.side(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event("resize")); });
  }],
  ["scrolling the thread", async () => {
    if (!NYTT_ARK) return rapport.hopp("the thread scrolls under the finger", GAMMELT);
    await sjekkRulling();
  }],
  ["a slow drag", async () => {
    if (!NYTT_ARK) return rapport.hopp("a slow drag hides the sheet", GAMMELT);
    let drar = true;
    const film = async () => { while (drar) await bilde("slow-drag"); };
    await Promise.all([dra(30, 200, SAKTE).finally(() => { drar = false; }), film()]);
    await sjekkLukket("after a slow drag");
  }],
  ["the pill tap again, and a flick", async () => {
    if (!NYTT_ARK) return rapport.hopp("a flick hides the sheet", GAMMELT);
    await trykkPaa("pille");
    await sjekkTastatur("after the second pill tap");
    await tilToppen();
    await rykk(30, 80); // shorter than the 96 px a slow drag needs
    await sjekkLukket("after a flick");
  }],
  ["✕, after the app changed the address", async () => {
    if (!NYTT_ARK) return rapport.hopp("✕ closes the sheet", GAMMELT);
    if ((await les()).ark) await trykkPaa("lukk");
    await til(async () => (await les()).pille);
    await trykkPaa("pille");
    await til(() => s.tastatur());
    await s.side(() => history.pushState({}, "", "?scenario=lang&side=2"));
    await sjekkTastatur("after pushState");
    await trykkPaa("lukk");
    await sjekkLukket("after ✕");
  }],
  ["a fresh page", async () => {
    await aapneSide("scenario=lang");
    await forsteTrykk("fresh page");
  }],
  ["a page with a scroller of its own", async () => {
    if (!NYTT_ARK) return rapport.hopp("an inner scroller keeps its place", GAMMELT);
    await aapneSide("indre&scenario=lang");
    await forsteTrykk("inner scroller");
    await sjekkTastatur("inner scroller, pill tap");
    await tastaturNedOgOpp("inner scroller, ");
    await trykkPaa("lukk");
    await sjekkLukket("inner scroller, after ✕");
  }],
  ["turning while typing", async () => {
    await aapneSide("scenario=lang");
    await trykkPaa("pille");
    await sjekkTastatur("before turning");
    await s.side(opptaker);
    for (const b of ["h", "v"]) await s.trykk(...await s.tast(b));
    const foer = (await iRo()).vv;
    await snu("LANDSCAPE");
    await sjekkLiggende("landscape");
    await s.trykk(...await s.tast("a"));
    await sjekkLiggende("landscape, one key");
    await snu("PORTRAIT");
    const igjen = await iRo();
    sjekk("turned back: sheet, focus and text", igjen.ark !== null && igjen.fokus && (await tekst()).toLowerCase() === "hva",
      { ark: igjen.ark !== null, fokus: igjen.fokus, tekst: await tekst() });
    sjekk("turned back: the visible height is honest", Math.abs(igjen.vv.height - foer.height) <= 5 && igjen.vv.top <= 1,
      rund({ foer, naa: igjen.vv }));
    await sjekkTastatur("portrait again", false);
    const skyv = async (navn, f) => {
      if ((await les()).vv.top < 2) return;
      await f();
      await vent(1500);
      const m = await iRo();
      const fil = await bilde(`nudge-${navn}`);
      const t = await s.tastatur();
      console.log(`NUDGE ${navn}`, JSON.stringify(m.vv), "scrollY", m.scrollY, "keys", t?.y,
        JSON.stringify(t && await sideMellom(fil, t.dekker - 5, t.y, t.width)));
    };
    await skyv("scroll-1", () => s.side(() => { scrollTo(0, scrollY + 1); }));
    await skyv("overflow", () => s.side(() => {
      const d = document.documentElement;
      d.style.overflow = ""; d.offsetHeight; scrollBy(0, 1); scrollBy(0, -1); d.style.overflow = "hidden";
    }));
    await skyv("key", async () => s.trykk(...await s.tast("a")));
    await skyv("focus", () => s.side(() => {
      const f = document.querySelector(".cw-bar-field"); f.blur(); f.focus({ preventScroll: true });
    }));
    await trykkPaa("lukk");
    await sjekkLukket("turned back, after ✕");
    await sjekkAerlig("turned back, after ✕");
  }],
  ...["✕"].map((vei) => [`closing in landscape with ${vei}`, async () => {
    await aapneSide("scenario=lang");
    await trykkPaa("pille");
    await sjekkTastatur(`before landscape and ${vei}`);
    await s.side(opptaker);
    await s.trykk(...await s.tast("h"));
    await snu("LANDSCAPE");
    await sjekkLiggende(`landscape, before ${vei}`);
    const m0 = await iRo();
    await s.trykk(m0.layout.width / 2, 4);
    await vent(3000);
    await sjekkLiggende("landscape, Safari's address bar out");
    if (vei === "✕") {
      await s.trykk(...await knapp("Done"));
      await til(async () => !(await s.tastatur()), 10_000);
      await vent(1500);
      const uten = await iRo();
      await bilde("landscape-keyboard-down");
      sjekk("landscape, keyboard down: the head is back", uten.lukk !== null && uten.lukk.bottom > uten.lukk.top,
        rund({ lukk: uten.lukk, vv: uten.vv }));
      await trykkPaa("lukk");
    }
    await til(async () => !(await les()).ark, 5000);
    await vent(2500);
    const naa = await iRo();
    await bilde(`landscape-closed-with-${vei}`);
    const flate = await s.side(() => [document.querySelector(".cw-bar").dataset.flate, document.activeElement?.className]);
    sjekk(`landscape, after ${vei}: the desktop form, with the text`,
      naa.ark === null && naa.pille === null && flate[0] === "desktop" && (await tekst()).toLowerCase() === "h",
        { flate, tekst: await tekst() });
    sjekk(`landscape, after ${vei}: no keyboard`, !(await s.tastatur()), {});
    await sjekkAerlig(`landscape, after ${vei}`);
    await snu("PORTRAIT");
    await sjekkLukket(`landscape, ${vei}, turned back`);
    await sjekkAerlig(`landscape, ${vei}, turned back`);
  }]),
  ["the same turns on a page without the bar", async () => {
    for (const tastatur of [false, true]) {
      await aapneSide("scenario=lang");
      await s.side(() => {
        document.querySelector(".cw-bar").remove();
        document.body.insertAdjacentHTML("beforeend",
          '<input aria-label="ren" style="position:fixed;top:120px;left:80px;width:200px;height:40px;font-size:16px">');
      });
      await s.side(opptaker);
      if (tastatur) {
        const r = await s.ramme("ren");
        await s.trykk(r.x + r.width / 2, r.y + r.height / 2);
        await til(() => s.tastatur());
      }
      const y0 = await s.side(() => scrollY);
      await snu("LANDSCAPE", false);
      const y1 = await s.side(() => scrollY);
      await snu("PORTRAIT", false);
      const y2 = await s.side(() => [scrollY, visualViewport.height, visualViewport.offsetTop, innerHeight]);
      await bilde(`no-bar-keyboard-${tastatur}`);
      console.log(`NOBAR keyboard ${tastatur}: scrollY ${y0}, landscape ${y1}, back ${JSON.stringify(y2)}`);
    }
  }],
];

/** Loads the demo, scrolls the page (or its inner scroller) down, and notes where it stands. */
async function aapneSide(sporring) {
  await s.apne(`${demo.url}?${sporring}`);
  if (!await til(async () => (await les()).pille)) throw new Error("the demo never showed the pill");
  const indre = sporring.includes("indre"); // the document itself has nothing to scroll there
  await s.side((y, i) => { i ? document.querySelector(".demo-view").scrollTop = y : scrollTo(0, y); }, RULL, indre);
  if (!await til(async () => Math.abs((await les()).scrollY - RULL) <= 1)) {
    throw new Error(`the page stands at ${(await les()).scrollY}, not where it was put`);
  }
  await s.side(noterHendelser);
  await vent(2000); // Safari's own bars settle after a load, and a tap before that can be lost
  await s.lukkTips(1000); // on a slow simulator the tip comes later than the first wait for it
  start = sted(await festet("pille"));
}

async function kjor() {
  await s.apne(demo.url);
  console.log(`Safari's first-run tip: ${await s.lukkTips(12_000)}`);
  await aapneSide("scenario=lang");
  if (process.env.KUN) {
    await trykkPaa("pille");
    await sjekkTastatur("small phone");
  }
  const kun = process.env.KUN ? new RegExp(process.env.KUN) : /./;
  for (const [navn, steg] of STEG.filter(([n]) => kun.test(n))) {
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
  const valg = { enhet: process.env.ENHET ?? "iPhone 17", ios: process.env.IOS, wda: process.env.WDA };
  // A simulator that boots for the first time can outlast the first try; it is up by the second.
  s = await startSafari(valg).catch((feil) => {
    console.log(`Trying again: ${feil.message}`);
    return startSafari(valg);
  });
  await kjor();
} catch (feil) {
  if (feil instanceof DriverFeil) {
    console.error(`::error::The simulator or Appium failed, not a check: ${feil.message}`);
    process.exitCode = 2;
  } else sjekk("the demo could be opened and driven", false, feil.message);
} finally {
  const tittel = `## ${s?.versjon ?? "no simulator"}, bar ${version}`;
  await writeFile(`${UT}/checks.json`, JSON.stringify({ tittel, rader: rapport.rader }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${tittel}\n\n${rapport.tabell()}\n`);
  }
  await s?.slutt().catch(() => {});
  await demo.lukk();
}
if (rapport.feilet()) process.exitCode = 1; // also when the simulator died afterwards: the red check still stands
