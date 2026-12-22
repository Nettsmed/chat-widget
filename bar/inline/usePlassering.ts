// Places the pill and the card at the marked text. Both sit in the page where the app rendered `AiInline`, so they
// scroll with the text; the place is read again on scroll and resize for an app that renders them elsewhere.
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { InlineRekt } from "./types";

const KORT_BREDDE = 440;
const KANT = 8;
/** The same as `scroll-margin` on the card. */
const LUFT = 12;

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
 * How far down the window shows the page. iOS leaves `innerHeight` as it was when the keyboard comes up. Without
 * `offsetTop`: measured in Safari on iOS 26.5 and 27.2, `getBoundingClientRect` counts from the top of what shows.
 */
export function synligHoyde(): number {
  const vv = window.visualViewport;
  return vv && Math.abs(vv.scale - 1) < 0.01 ? Math.min(window.innerHeight, vv.height) : window.innerHeight;
}

/** Brings the whole card that `el` is in into view, moving the page no more than needed. */
export function visKortet(el: Element | null) {
  const kort = el?.closest(".cw-inline-kort");
  if (!kort) return;
  kort.scrollIntoView?.({ block: "nearest" });
  // Safari on iOS 26 counts the page behind its floating bar as in view, and leaves the card's foot there.
  const { top, bottom } = kort.getBoundingClientRect();
  const mangler = Math.min(bottom + LUFT - synligHoyde(), top - LUFT);
  if (mangler > 0) window.scrollBy(0, mangler);
}

/**
 * Over the marked text; under it on mobile and when there is no room above. On mobile it leaves room for the phone's
 * own menu (Copy, Paste), which lies on top of the page: iOS puts it over or under the text, up to 62 px away.
 */
export const plasserPille = (mobil: boolean): Plasser => (el, rekt, rot) => {
  const hoyde = el.offsetHeight;
  const luft = mobil ? 68 : 6;
  const over = rekt.top - hoyde - luft;
  const under = rekt.bottom + luft;
  let topp = mobil || over < KANT ? under : over;
  const nederst = synligHoyde() - KANT - hoyde;
  if (topp > nederst) topp = Math.max(KANT, Math.min(over, nederst));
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
    };
  }, [aktiv, oppdater, rotRef]);
}
