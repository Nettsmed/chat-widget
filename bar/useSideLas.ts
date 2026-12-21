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
 * address is the app's own navigation, and the place it scrolls to is the one to hold.
 */
function holdSted(): () => void {
  let [adresse, x, y] = [location.href, window.scrollX, window.scrollY];
  const tilbake = () => {
    if (location.href !== adresse) [adresse, x, y] = [location.href, window.scrollX, window.scrollY];
    else if (window.scrollX !== x || window.scrollY !== y) window.scrollTo({ left: x, top: y, behavior: "instant" });
  };
  window.addEventListener("scroll", tilbake);
  return () => { window.removeEventListener("scroll", tilbake); tilbake(); };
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
    el?.addEventListener("touchmove", stopp, { passive: false });
    return () => {
      slippSted();
      if (side.style.overflow === "hidden") side.style.overflow = forrige;
      el?.removeEventListener("touchmove", stopp);
    };
  }, [ark]);
}
