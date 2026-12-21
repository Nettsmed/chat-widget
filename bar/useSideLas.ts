"use client";
// The page behind the open sheet stands still. `overflow: hidden` on the page is not enough on iOS, so a touch that
// has nothing to scroll in the sheet is stopped as well.
import { useEffect, type RefObject } from "react";

const RULLER = /auto|scroll/;

/** True when something between `mal` and `ark` can scroll, so the touch is that element's. */
function kanRulle(mal: Element, ark: HTMLElement): boolean {
  for (let el: Element | null = mal; el && el !== ark; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
    const stil = getComputedStyle(el);
    if (el.scrollHeight > el.clientHeight && RULLER.test(stil.overflowY)) return true;
    if (el.scrollWidth > el.clientWidth && RULLER.test(stil.overflowX)) return true;
  }
  return false;
}

/**
 * The element whose `overflow` the window uses: `<html>`, or `<body>` when `<html>` has none. Locking the other one
 * would make `<body>` a scroll container of its own, and the page would jump to its top.
 */
function sideRuller(): HTMLElement {
  const rot = document.documentElement;
  const { overflow } = getComputedStyle(rot);
  return overflow && overflow !== "visible" ? rot : document.body;
}

const FELT = "textarea, input, select, [contenteditable]:not([contenteditable='false'])";
/** How long (ms) after a field got focus, or the visible part shrank, a scroll of the page is the keyboard's doing. */
const TASTATUR_MS = 700;

/** A visible part that shrinks less than this (px) is not a keyboard. */
const TASTATUR_PX = 80;

/** Whether the keyboard may be coming up now (a field in `ark` got focus, or the visible part shrank), and was up. */
function folgTastatur(ark: HTMLElement | null) {
  const vv = window.visualViewport;
  const iFelt = (el: Element | null) => !!el?.matches(FELT) && !!ark?.contains(el);
  const full = vv?.height ?? 0;
  let [hoyde, varOppe] = [full, false];
  let sist = iFelt(document.activeElement) ? performance.now() : -Infinity;
  const fokus = (e: FocusEvent) => { if (iFelt(e.target as Element)) sist = performance.now(); };
  const endret = () => {
    if (vv!.height < hoyde) sist = performance.now();
    hoyde = vv!.height;
    varOppe ||= full - hoyde >= TASTATUR_PX;
  };
  ark?.addEventListener("focusin", fokus);
  vv?.addEventListener("resize", endret);
  return {
    kommer: () => performance.now() - sist < TASTATUR_MS,
    varOppe: () => varOppe,
    slipp: () => {
      ark?.removeEventListener("focusin", fokus);
      vv?.removeEventListener("resize", endret);
    },
  };
}

/**
 * iOS can shift the page for its keyboard, locked or not. The returned function puts the page back, but only from the
 * place the keyboard moved it to: a page the app has scrolled or left stays as it is.
 */
function huskPlass(ark: HTMLElement | null): () => void {
  const [bredde, adresse] = [window.innerWidth, location.href];
  const tastatur = folgTastatur(ark);
  const her = (): [number, number] => [window.scrollX, window.scrollY];
  let [plass, skift] = [her(), null as [number, number] | null];
  const rullet = () => {
    if (tastatur.kommer()) skift = her();
    else [plass, skift] = [her(), null];
  };
  window.addEventListener("scroll", rullet, { passive: true });
  return () => {
    tastatur.slipp();
    window.removeEventListener("scroll", rullet);
    // A turned phone has another layout, where the old position means nothing.
    if (!skift || !tastatur.varOppe() || window.innerWidth !== bredde || location.href !== adresse) return;
    const [x, y] = her();
    if (x !== skift[0] || y !== skift[1] || (x === plass[0] && y === plass[1])) return;
    window.scrollTo({ left: plass[0], top: plass[1], behavior: "instant" });
  };
}

/**
 * Stops the window from scrolling, with a rule in bar.css. An attribute and not an inline style: app dialogs save and
 * restore the inline `overflow`, and would keep the sheet's lock after it closed. The cleanup unlocks, and undoes what
 * the keyboard did.
 */
function lasVindu(ark: HTMLElement | null): () => void {
  const side = sideRuller();
  const tilbake = huskPlass(ark);
  side.setAttribute("data-cw-bar-las", "");
  return () => {
    side.removeAttribute("data-cw-bar-las");
    tilbake();
  };
}

/** Locks the page while the sheet is mounted, and puts it back as it was. Two fingers (zoom) are left alone. */
export function useSideLas(ark: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ark.current;
    const losVindu = lasVindu(el);
    const stopp = (e: TouchEvent) => {
      if (e.touches.length === 1 && e.cancelable && !kanRulle(e.target as Element, el!)) e.preventDefault();
    };
    el?.addEventListener("touchmove", stopp, { passive: false });
    return () => {
      losVindu();
      el?.removeEventListener("touchmove", stopp);
    };
  }, [ark]);
}
