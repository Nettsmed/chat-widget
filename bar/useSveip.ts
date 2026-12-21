"use client";
// Drag to hide: touch on the sheet → its transform, and `skjul` when it is let go past the threshold. The decisions
// are in bar/sveip.ts. It only moves and hides: the stream and the field's text live above the sheet and are untouched.
import { useEffect, useRef, type RefObject } from "react";
import { fartVedSlipp, kanDra, lasRetning, skalSkjule, skjulVarighet, type Prove, type SveipSone } from "./sveip";

const TILBAKE_MS = 220;
const FELT = "textarea, input, select, [contenteditable]:not([contenteditable='false'])";

const roligBevegelse = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function soneFor(mal: Element): SveipSone {
  if (mal.closest(FELT)) return "annet";
  if (mal.closest(".cw-bar-grab, .cw-bar-sheet-head")) return "handtak";
  return mal.closest(".cw-bar-sheet-body") ? "traad" : "annet";
}

/** Moves the sheet `y` px down and fades the scrim with it. `ms` null: follow the finger. */
function flytt(ark: HTMLElement, slor: HTMLElement | null, y: number, ms: number | null) {
  ark.style.animation = "none";
  ark.style.transition = ms === null ? "none" : `transform ${ms}ms ease-out`;
  ark.style.transform = `translate3d(0, ${y}px, 0)`;
  if (!slor) return;
  slor.style.animation = "none";
  slor.style.transition = ms === null ? "none" : `opacity ${ms}ms ease-out`;
  slor.style.opacity = String(Math.max(0, 1 - y / Math.max(1, ark.offsetHeight)));
}

/** Back at rest: no transform, so the sheet is not a containing block for what the app puts in it. */
function iRo(ark: HTMLElement, slor: HTMLElement | null) {
  ark.style.transform = ark.style.transition = "";
  if (slor) slor.style.opacity = slor.style.transition = "";
}

/** The two ways a drag ends: back up, or off the screen and then `skjul`. */
function lagSlutt(ark: HTMLElement, slor: HTMLElement | null, skjul: () => void) {
  let ferdig: ReturnType<typeof setTimeout> | undefined;
  let skjuler = false;
  const etter = (ms: number, f: () => void) => {
    clearTimeout(ferdig);
    if (roligBevegelse()) f();
    else ferdig = setTimeout(f, ms);
  };
  return {
    avbryt: () => clearTimeout(ferdig),
    /** True while the sheet is on its way out: a new touch does nothing. */
    skjuler: () => skjuler,
    tilbake: () => {
      flytt(ark, slor, 0, TILBAKE_MS);
      etter(TILBAKE_MS, () => iRo(ark, slor));
    },
    ut: (y: number, fart: number) => {
      const ut = Math.max(ark.offsetHeight, window.innerHeight - ark.offsetTop) + 2;
      const ms = skjulVarighet(ut - y, fart);
      skjuler = true;
      flytt(ark, slor, ut, ms);
      etter(ms, skjul);
    },
  };
}

type Drag = { x: number; y: number; tatt: boolean; naa: number; prover: Prove[] };

/** Binds the drag to `ark`. Returns the cleanup. */
function lyttEtterSveip(ark: HTMLElement, slor: HTMLElement | null, skjul: () => void): () => void {
  let drag: Drag | null = null;
  const slutt = lagSlutt(ark, slor, skjul);
  const start = (e: TouchEvent) => {
    const t = e.touches[0];
    if (drag?.tatt) slutt.tilbake(); // a second finger ends the drag
    drag = null;
    if (slutt.skjuler() || !t || e.touches.length > 1) return;
    const rull = ark.querySelector(".cw-bar-thread")?.scrollTop ?? 0;
    if (kanDra(soneFor(e.target as Element), rull)) {
      drag = { x: t.clientX, y: t.clientY, tatt: false, naa: 0, prover: [] };
    }
  };
  /** Takes the touch once it is a drag downwards; a touch that goes another way is left to the browser. */
  const ta = (d: Drag, dx: number, dy: number): boolean => {
    if (d.tatt) return true;
    const retning = lasRetning(dx, dy);
    if (retning === "slipp") drag = null;
    if (retning !== "dra") return false;
    d.tatt = true;
    slutt.avbryt();
    // Lower the keyboard, and keep the focus in the dialog.
    if (document.activeElement?.matches(FELT)) ark.focus({ preventScroll: true });
    return true;
  };
  const bevegelse = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!drag || !t) return;
    const dy = t.clientY - drag.y;
    if (!ta(drag, t.clientX - drag.x, dy)) return;
    if (e.cancelable) e.preventDefault();
    drag.naa = Math.max(0, dy);
    drag.prover = [...drag.prover.slice(-29), { t: e.timeStamp, y: dy }];
    flytt(ark, slor, drag.naa, null);
  };
  const slipp = (e: TouchEvent) => {
    const d = drag;
    drag = null;
    if (!d?.tatt) return;
    const fart = fartVedSlipp(d.prover, e.timeStamp);
    if (e.type !== "touchcancel" && skalSkjule(d.naa, fart)) slutt.ut(d.naa, fart);
    else slutt.tilbake();
  };
  const lyttere: [string, (e: TouchEvent) => void, boolean][] = [
    ["touchstart", start, true], ["touchmove", bevegelse, false], ["touchend", slipp, true],
    ["touchcancel", slipp, true],
  ];
  for (const [navn, f, passive] of lyttere) ark.addEventListener(navn, f as EventListener, { passive });
  return () => {
    slutt.avbryt();
    for (const [navn, f] of lyttere) ark.removeEventListener(navn, f as EventListener);
  };
}

/** Drag the sheet down to hide it. `skjul` is read when the drag ends, so it need not be memoized. */
export function useSveip(ark: RefObject<HTMLElement | null>, slor: RefObject<HTMLElement | null>, skjul: () => void) {
  const siste = useRef(skjul);
  siste.current = skjul;
  useEffect(() => {
    if (!ark.current) return;
    return lyttEtterSveip(ark.current, slor.current, () => siste.current());
  }, [ark, slor]);
}
