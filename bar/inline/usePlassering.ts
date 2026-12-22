// Places the pill and the card at the marked text. Both sit in the page where the app rendered `AiInline`, so they
// scroll with the text; the place is read again on scroll and resize for an app that renders them elsewhere.
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { InlineRekt } from "./types";

const KORT_BREDDE = 440;
const KANT = 8;
/** The same as `scroll-margin` on the card. */
const LUFT = 12;
/** How far from the marked text iOS's own menu reaches, over or under it. Measured on iOS 26.5. */
const MENY = 62;

/** `rot` is a zero-height line across the app's container: its corner is the origin, its width what there is to use. */
type Plasser = (el: HTMLElement, rekt: InlineRekt, rot: DOMRect) => void;

/** Keeps a box of `bredde` inside both the container and the window. */
function venstre(rekt: InlineRekt, rot: DOMRect, bredde: number): number {
  const maks = Math.min(rot.width, window.innerWidth - KANT - rot.left) - bredde;
  return Math.max(0, Math.min(rekt.left - rot.left, maks));
}

/** Under the marked text, at most 440 px wide. */
export const plasserKort: Plasser = (el, rekt, rot) => {
  const bredde = Math.min(KORT_BREDDE, rot.width);
  el.style.width = `${bredde}px`;
  el.style.left = `${venstre(rekt, rot, bredde)}px`;
  el.style.top = `${rekt.bottom - rot.top + 6}px`;
};

/**
 * The part of the window that shows, counted as `getBoundingClientRect` counts. The keyboard shrinks it and leaves
 * `innerHeight`. Where it starts depends on the browser when the keyboard has panned the page: Chrome measures from
 * the layout, Safari on iOS from what shows. `pageTop` and the document's own place give the answer for both.
 */
function maalSynlig(): { topp: number; bunn: number; vinduBunn: number } {
  const vv = window.visualViewport;
  if (!vv || Math.abs(vv.scale - 1) >= 0.01) {
    return { topp: 0, bunn: window.innerHeight, vinduBunn: window.innerHeight };
  }
  const side = document.documentElement;
  const marg = Number.parseFloat(getComputedStyle(side).marginTop) || 0; // an admin bar's room, for one
  const topp = Math.max(0, (vv.pageTop ?? 0) + side.getBoundingClientRect().top - marg) || 0;
  // `vinduBunn`: where the window's own foot (what an app's fixed bar sits on) lies in the same coordinates. Chrome counts
  // from the layout, so it stays at `innerHeight` (`offsetTop` equals `topp`); Safari on iOS counts from what shows, so
  // the pan moves it up.
  const pan = (vv.offsetTop ?? 0) - topp;
  return { topp, bunn: topp + Math.min(window.innerHeight, vv.height), vinduBunn: window.innerHeight - pan };
}

export function synligDel(): { topp: number; bunn: number } {
  const { topp, bunn } = maalSynlig();
  return { topp, bunn };
}

/** What scrolls `el`: a pane, the window, or nothing (a fixed panel). */
function rulleflate(el: Element): Element | Window | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const { overflowY, position } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) return p;
    if (position === "fixed") return null;
  }
  return window;
}

/** What shows of the place `el` scrolls in: the window over the keyboard, and inside that its own pane. */
function rom(el: Element): { topp: number; bunn: number } {
  const del = synligDel();
  const flate = rulleflate(el);
  if (!(flate instanceof Element)) return del;
  const { top, bottom } = flate.getBoundingClientRect();
  return { topp: Math.max(del.topp, top), bunn: Math.min(del.bunn, bottom) };
}

/**
 * Brings `el` into view, moving the page no more than needed. Safari on iOS 26 counts the page behind its floating bar
 * and the keyboard as in view, and leaves the foot there, so the rest is measured. The top wins if not all fits.
 */
function visHele(el: Element, block: "nearest" | "center") {
  // Not smooth, also where the page is: the place is read right after.
  el.scrollIntoView?.({ block, behavior: "instant" });
  const { top, bottom } = el.getBoundingClientRect();
  const { topp, bunn } = rom(el);
  const nede = bottom + LUFT - bunn;
  const oppe = top - LUFT - topp;
  let mangler = 0;
  if (nede > 0 && oppe > 0) mangler = Math.min(nede, oppe);
  else if (nede < 0 && oppe < 0) mangler = Math.max(nede, oppe);
  if (mangler) rulleflate(el)?.scrollBy({ top: mangler, behavior: "instant" });
}

/** Brings the whole card that `el` is in into view. */
export function visKortet(el: Element | null) {
  const kort = el?.closest(".cw-inline-kort");
  if (kort) visHele(kort, "nearest");
}

/**
 * Brings a field in the card out from behind the keyboard, with the whole card where there is room for it: Safari puts
 * the field in the middle, and the suggestion the user writes about is then cut.
 */
export function visFeltet(felt: Element) {
  const dekket = (el: Element) => {
    const { top, bottom } = el.getBoundingClientRect();
    const { topp, bunn } = rom(el);
    return top < topp || bottom > bunn;
  };
  if (dekket(felt)) visHele(felt, "center");
  const kort = felt.closest(".cw-inline-kort");
  if (!kort || !dekket(kort)) return;
  const { topp, bunn } = rom(kort);
  if (kort.getBoundingClientRect().height + 2 * LUFT <= bunn - topp) visHele(kort, "nearest");
}

/**
 * Over the marked text; under it on mobile and when there is no room above. On mobile it leaves room for the phone's
 * own menu (Copy, Paste), which lies on top of the page: iOS puts it over or under the text, up to 62 px away.
 * `bunnOpptatt`: px at the window's foot that the app's own bar covers; the pill stays above them when it can.
 * The limit is the higher of the keyboard's top and the bar's top: the bar lies under the keys and takes no room
 * from them. The pill never moves onto the marked text, or onto the phone's menu, to get clear of the bar: with no
 * room for all three, or none above the bar at all, it stands where it would without the bar.
 */
export const plasserPille = (mobil: boolean, bunnOpptatt = 0): Plasser => (el, rekt, rot) => {
  const hoyde = el.offsetHeight;
  const luft = mobil ? MENY + 6 : 6;
  const over = rekt.top - hoyde - luft;
  const under = rekt.bottom + luft;
  const del = maalSynlig();
  const overst = del.topp + KANT;
  const grense = bunnOpptatt > 0 ? Math.min(del.bunn, del.vinduBunn - bunnOpptatt) : del.bunn;
  const sted = (bunn: number) => {
    const nederst = (bunn > 0 ? grense : del.bunn) - KANT - hoyde;
    let topp = mobil || over < KANT ? under : over;
    if (topp > nederst) {
      // With no room for the gap on either side: the bottom, unless that is on the text or a menu right under it.
      const underTeksten = mobil && over < overst && nederst >= rekt.bottom + MENY;
      topp = underTeksten ? nederst : Math.max(overst, Math.min(over, nederst));
    }
    return topp;
  };
  const dekker = (topp: number) => {
    const fra = rekt.top - (mobil ? MENY : 0);
    const til = rekt.bottom + (mobil ? MENY : 0);
    return topp + hoyde > fra && topp < til && (mobil || topp + hoyde > rekt.top);
  };
  const medBar = bunnOpptatt > 0 ? sted(bunnOpptatt) : sted(0);
  const romOverBar = grense - KANT - hoyde >= overst;
  const topp = bunnOpptatt > 0 && (!romOverBar || dekker(medBar)) ? sted(0) : medBar;
  el.style.left = `${venstre(rekt, rot, el.offsetWidth)}px`;
  el.style.top = `${topp - rot.top}px`;
};

/**
 * Places `el` before paint whenever `naar` changes, and on scroll and resize. Written straight to the element, so the
 * focus and scroll that follow in the same commit see the right place.
 */
export function usePlassering(
  rotRef: RefObject<HTMLElement | null>, elRef: RefObject<HTMLElement | null>,
  anker: (() => InlineRekt | null) | null, plasser: Plasser, naar: unknown,
) {
  const siste = useRef({ anker, plasser });
  siste.current = { anker, plasser };
  const oppdater = useCallback(() => {
    const rekt = siste.current.anker?.();
    if (rekt && elRef.current && rotRef.current) {
      siste.current.plasser(elRef.current, rekt, rotRef.current.getBoundingClientRect());
    }
  }, [elRef, rotRef]);
  const aktiv = anker !== null;
  useLayoutEffect(oppdater, [oppdater, aktiv, naar]);
  useEffect(() => {
    if (!aktiv) return;
    let ramme = 0;
    const senere = () => {
      cancelAnimationFrame(ramme);
      ramme = requestAnimationFrame(oppdater);
    };
    document.addEventListener("scroll", senere, { capture: true, passive: true });
    window.addEventListener("resize", senere);
    window.visualViewport?.addEventListener("resize", senere); // the keyboard
    window.visualViewport?.addEventListener("scroll", senere); // the page panned over it
    // The container can change without the window doing so: its width (a side panel), its height (text or images above).
    const vakt = typeof ResizeObserver === "function" ? new ResizeObserver(senere) : undefined;
    if (rotRef.current) vakt?.observe(rotRef.current);
    if (rotRef.current?.offsetParent) vakt?.observe(rotRef.current.offsetParent);
    return () => {
      vakt?.disconnect();
      cancelAnimationFrame(ramme);
      document.removeEventListener("scroll", senere, { capture: true });
      window.removeEventListener("resize", senere);
      window.visualViewport?.removeEventListener("resize", senere);
      window.visualViewport?.removeEventListener("scroll", senere);
    };
  }, [aktiv, oppdater, rotRef]);
}
