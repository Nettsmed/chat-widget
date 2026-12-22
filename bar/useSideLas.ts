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
 * iOS scrolls the page to the caret when the keyboard comes up again, whatever `overflow` says: put it back. A new
 * address is the app's own navigation, and the place it scrolls to is the one to hold. A phone that turns has one
 * place for each width: iOS moves the page as it turns, and moves it as far the other way when it turns back.
 */
function holdSted(): () => void {
  let adresse = location.href;
  const steder = new Map<number, [x: number, y: number]>();
  const hold = () => {
    const naa: [number, number] = [window.scrollX, window.scrollY];
    if (location.href !== adresse) steder.clear();
    adresse = location.href;
    const [left, top] = steder.get(window.innerWidth) ?? naa;
    steder.set(window.innerWidth, [left, top]);
    if (naa[0] !== left || naa[1] !== top) window.scrollTo({ left, top, behavior: "instant" });
  };
  hold();
  for (const navn of ["resize", "scroll"]) window.addEventListener(navn, hold);
  return () => {
    for (const navn of ["resize", "scroll"]) window.removeEventListener(navn, hold);
    hold();
  };
}

/** A tap in a field focuses it from here, because iOS scrolls the page to a field it focuses itself. */
function fokuserUtenRulling(ark: HTMLElement | null): () => void {
  let flyttet = false;
  const ned = () => { flyttet = false; };
  const flytt = () => { flyttet = true; };
  const opp = (e: TouchEvent) => {
    const felt = (e.target as Element).closest<HTMLElement>("textarea, input");
    if (!felt || flyttet || felt === document.activeElement || !e.cancelable) return;
    e.preventDefault();
    felt.focus({ preventScroll: true });
  };
  ark?.addEventListener("touchstart", ned, { passive: true });
  ark?.addEventListener("touchmove", flytt, { passive: true });
  ark?.addEventListener("touchend", opp);
  return () => {
    ark?.removeEventListener("touchstart", ned);
    ark?.removeEventListener("touchmove", flytt);
    ark?.removeEventListener("touchend", opp);
  };
}

/** Locks the page while the sheet is mounted, and puts it back as it was. Two fingers (zoom) are left alone. */
export function useSideLas(ark: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ark.current;
    const side = document.documentElement;
    const forrige = side.style.overflow;
    side.style.overflow = "hidden";
    const slippSted = holdSted();
    const stopp = (e: TouchEvent) => {
      if (e.touches.length === 1 && e.cancelable && !kanRulle(e.target as Element, el!)) e.preventDefault();
    };
    const slippFelt = fokuserUtenRulling(el);
    el?.addEventListener("touchmove", stopp, { passive: false });
    return () => {
      slippSted();
      slippFelt();
      if (side.style.overflow === "hidden") side.style.overflow = forrige;
      el?.removeEventListener("touchmove", stopp);
    };
  }, [ark]);
}
