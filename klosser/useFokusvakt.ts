"use client";
import { useEffect, type RefObject } from "react";
import { fokuserbare } from "./Ark";

/** `rot`: everything the surface draws, focusable by script. `ark`: the phone's sheet, while it is open. */
type Refs = { rot: RefObject<HTMLElement | null>; ark: RefObject<HTMLElement | null> };

/**
 * Some buttons go away on their own click («Prøv igjen», «Nytt svar»), and the focus falls out of the surface with them.
 * The next key puts it back in the sheet (desktop: the root) first, so Tab and Esc work as if it never left.
 */
export function useFokusvakt(mobil: boolean, refs: Refs) {
  useEffect(() => {
    let siste: Element | null = null;
    const merk = (e: Event) => {
      const mal = e.target as Element;
      if (e.type === "focusin") siste = refs.rot.current?.contains(mal) ? mal : null;
      else if (!refs.rot.current?.contains(mal)) siste = null;
    };
    const tast = (e: globalThis.KeyboardEvent) => {
      if (document.activeElement !== document.body || !siste || siste.isConnected) return;
      (mobil ? refs.ark : refs.rot).current?.focus({ preventScroll: true });
      // The sheet's own Tab trap does not hear this key, and backwards from the sheet is the page behind.
      if (!mobil || !refs.ark.current || e.key !== "Tab" || !e.shiftKey) return;
      e.preventDefault();
      fokuserbare(refs.ark.current).at(-1)?.focus();
    };
    document.addEventListener("keydown", tast, true);
    for (const navn of ["focusin", "pointerdown"]) document.addEventListener(navn, merk, true);
    return () => {
      document.removeEventListener("keydown", tast, true);
      for (const navn of ["focusin", "pointerdown"]) document.removeEventListener(navn, merk, true);
    };
  }, [mobil, refs]);
}
