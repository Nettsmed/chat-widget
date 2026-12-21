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

/** Locks the page while the sheet is mounted, and puts it back as it was. Two fingers (zoom) are left alone. */
export function useSideLas(ark: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ark.current;
    const side = document.documentElement;
    const forrige = side.style.overflow;
    side.style.overflow = "hidden";
    // iOS scrolls the page to the caret on the first key, whatever `overflow` says. A fixed body has nothing to scroll.
    const kropp = document.body.style;
    const [x, y] = [window.scrollX, window.scrollY];
    const { position, top, left, right, width } = kropp;
    Object.assign(kropp, { position: "fixed", top: `${-y}px`, left: `${-x}px`, right: "0", width: "100%" });
    const stopp = (e: TouchEvent) => {
      if (e.touches.length === 1 && e.cancelable && !kanRulle(e.target as Element, el!)) e.preventDefault();
    };
    el?.addEventListener("touchmove", stopp, { passive: false });
    return () => {
      if (side.style.overflow === "hidden") side.style.overflow = forrige;
      Object.assign(kropp, { position, top, left, right, width });
      window.scrollTo({ left: x, top: y, behavior: "instant" });
      el?.removeEventListener("touchmove", stopp);
    };
  }, [ark]);
}
