// The demo as an iPhone test page: built, served on 127.0.0.1, and long enough to scroll. Shared by the drivers.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, preview } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

/** The page behind the bar is magenta: any of it showing where it should not is easy to find in a screenshot. */
const TESTSIDE = `
  .demo-app { height: auto; }
  .demo-main { background: #f0f; }
  .demo-view { flex: none; height: 3000px; background: repeating-linear-gradient(#f0f 0 100px, #d0d 100px 200px); }
`;

export async function serverDemo(port) {
  const outDir = await mkdtemp(join(tmpdir(), "bar-demo-"));
  const stil = { tag: "style", children: TESTSIDE, injectTo: "body" };
  const testside = { name: "testside", transformIndexHtml: () => [stil] };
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
    scrollY,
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
