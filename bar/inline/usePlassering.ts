// Places the pill and the card at the marked text. Both sit in the page where the app rendered `AiInline`, so they
// scroll with the text; the place is read again on scroll and resize for an app that renders them elsewhere.
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { InlineRekt } from "./types";

const KORT_BREDDE = 440;
const KANT = 8;

/** Brings the whole card that `el` is in into view, moving the page no more than needed. */
export function visKortet(el: Element | null) {
  el?.closest(".cw-inline-kort")?.scrollIntoView?.({ block: "nearest" });
}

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

/** Over the marked text; under it on mobile (the phone's own menu sits over) and when there is no room above. */
export const plasserPille = (mobil: boolean): Plasser => (el, rekt, rot) => {
  const hoyde = el.offsetHeight;
  const over = rekt.top - hoyde - 6;
  const under = rekt.bottom + (mobil ? 12 : 6);
  let topp = mobil || over < KANT ? under : over;
  const nederst = window.innerHeight - KANT - hoyde;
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
    // The container can change without the window doing so: its width (a side panel), its height (text or images above).
    const vakt = typeof ResizeObserver === "function" ? new ResizeObserver(senere) : undefined;
    if (rotRef.current) vakt?.observe(rotRef.current);
    if (rotRef.current?.offsetParent) vakt?.observe(rotRef.current.offsetParent);
    return () => {
      vakt?.disconnect();
      cancelAnimationFrame(ramme);
      document.removeEventListener("scroll", senere, { capture: true });
      window.removeEventListener("resize", senere);
    };
  }, [aktiv, oppdater, rotRef]);
}
