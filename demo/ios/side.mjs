// The demo as an iPhone test page: built, served on 127.0.0.1, and long enough to scroll. Shared by the drivers.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, preview } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

/**
 * The page behind the bar is magenta: any of it showing where it should not is easy to find in a screenshot. It
 * scrolls as a document, or with `?indre` in a box of its own, and it has a fixed strip at the top like an app's bar.
 */
const TESTSIDE = `
  .demo-main { background: #f0f; }
  .demo-props { height: 3000px; background: repeating-linear-gradient(#f0f 0 100px, #d0d 100px 200px); }
  .demo-view { padding: 0; }
  html:not([data-indre]) .demo-app { height: auto; }
  html:not([data-indre]) .demo-scroll { flex: none; overflow: visible; }
  .fast { position: fixed; top: 0; left: 0; right: 0; height: 24px; background: #0cf; }
`;
const FAST = "document.documentElement.toggleAttribute('data-indre', location.search.includes('indre'));"
  + "document.body.insertAdjacentHTML('beforeend', '<div class=fast></div>')";

export async function serverDemo(port) {
  const outDir = await mkdtemp(join(tmpdir(), "bar-demo-"));
  const tillegg = [["style", TESTSIDE], ["script", FAST]]
    .map(([tag, children]) => ({ tag, children, injectTo: "body" }));
  const testside = { name: "testside", transformIndexHtml: () => tillegg };
  await build({ root, logLevel: "error", plugins: [testside], build: { outDir, emptyOutDir: true } });
  const server = await preview({
    root, logLevel: "error", build: { outDir }, preview: { host: "127.0.0.1", port, strictPort: true },
  });
  return { url: `http://127.0.0.1:${port}/`, lukk: () => server.close() };
}

/** Runs in the page: where everything is, px from the layout viewport, and what the visual viewport shows. */
export function maal() {
  const vv = window.visualViewport;
  const boks = (velger) => {
    const el = [...document.querySelectorAll(velger)].at(-1);
    if (!el) return null;
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left, top, right, bottom };
  };
  const felt = document.querySelector(".cw-bar-field");
  const traad = document.querySelector(".cw-bar-thread");
  return {
    vv: { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height, scale: vv.scale },
    layout: { width: document.documentElement.clientWidth, height: innerHeight },
    // Only one of the two can scroll. The inner one is missing until the demo has rendered.
    scrollY: scrollY + (document.querySelector(".demo-scroll")?.scrollTop ?? 0),
    side: boks(".demo-props"),
    fast: boks(".fast"),
    pille: boks(".cw-bar-pill"),
    ark: boks(".cw-bar-sheet"),
    hode: boks(".cw-bar-sheet-head"),
    lukk: boks('.cw-bar-sheet-head [aria-label="Lukk"]'),
    felt: boks(".cw-bar-field"),
    fot: boks(".cw-bar-sheet-foot"),
    traad: boks(".cw-bar-thread"),
    melding: boks(".cw-bar-message"),
    rull: traad && { top: traad.scrollTop, maks: traad.scrollHeight - traad.clientHeight },
    fokus: felt !== null && document.activeElement === felt,
    skrift: felt && getComputedStyle(felt).fontSize,
    ferdige: document.querySelectorAll('.cw-bar-message[data-tilstand="ferdig"]').length,
  };
}

/** Runs in the page: notes what reaches it, so a red check can be told from a touch or key that never came. */
export function noterHendelser() {
  const logg = (window.logg = { finger: [], klikk: [], taster: [], hoyder: [], rullet: [] });
  const finger = (e) => {
    if (e.type === "touchstart") logg.finger = [];
    logg.finger.push([e.type.slice(5), Math.round(e.timeStamp), Math.round(e.changedTouches[0].clientY)]);
  };
  for (const navn of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
    addEventListener(navn, finger, { capture: true, passive: true });
  }
  addEventListener("click", (e) => { logg.klikk = [Math.round(e.timeStamp), e.target.className]; }, true);
  addEventListener("keydown", (e) => { logg.taster = [e.key, e.keyCode, e.isComposing]; }, true);
  const vv = window.visualViewport;
  const hoyde = () => { logg.hoyder = [...logg.hoyder.slice(-7), [Math.round(vv.height), Math.round(vv.offsetTop)]]; };
  for (const navn of ["resize", "scroll"]) vv.addEventListener(navn, hoyde);
  const indre = document.querySelector(".demo-scroll");
  const rulle = () => {
    const y = Math.round(window.scrollY + indre.scrollTop);
    if (logg.rullet.at(-1) !== y) logg.rullet.push(y);
  };
  addEventListener("scroll", rulle, true); // an inner scroller's event does not bubble
}

/** Collects the checks. A failed one never stops the run, so one run gives the whole list. */
export function lagRapport() {
  const rader = [];
  const legg = (status, navn, verdi) => {
    rader.push({ status, navn, verdi });
    console.log(`${status.padEnd(4)} ${navn}  ${JSON.stringify(verdi)}`);
  };
  return {
    rader,
    sjekk: (navn, ok, verdi) => legg(ok ? "ok" : "FEIL", navn, verdi),
    hopp: (navn, grunn) => legg("hopp", navn, grunn),
    feilet: () => rader.some((r) => r.status === "FEIL"),
    tabell: () => ["| | Check | Measured |", "|---|---|---|", ...rader.map(({ status, navn, verdi }) =>
      `| ${status} | ${navn} | \`${JSON.stringify(verdi).replaceAll("|", "/")}\` |`)].join("\n"),
  };
}
