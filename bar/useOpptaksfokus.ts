"use client";
// A recording hides the mic that started it, and its own controls go away when it ends. A focus that stood on one of them
// would fall out to the page, behind an open sheet too, so it moves along.
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type Ref = RefObject<HTMLElement | null>;

export function useOpptaksfokus(komponist: Ref, felt: Ref, tar: boolean) {
  const siste = useRef<Element | null>(null);
  const forrige = useRef(tar);
  useEffect(() => {
    // The last thing in the field row that had the focus. A press or a focus elsewhere forgets it.
    const merk = (e: Event) => {
      const inne = e.target instanceof Element && komponist.current?.contains(e.target);
      if (!inne) siste.current = null;
      else if (e.type === "focusin") siste.current = e.target as Element;
    };
    for (const navn of ["focusin", "pointerdown"]) document.addEventListener(navn, merk, true);
    return () => { for (const navn of ["focusin", "pointerdown"]) document.removeEventListener(navn, merk, true); };
  }, [komponist]);
  useLayoutEffect(() => {
    if (forrige.current === tar) return;
    forrige.current = tar;
    const el = siste.current;
    const naa = document.activeElement;
    if (!el || (naa !== document.body && naa !== el)) return;
    if (tar && el.closest("[hidden]")) {
      komponist.current?.querySelector<HTMLElement>(".cw-bar-opptak button")?.focus({ preventScroll: true });
    } else if (!tar && !el.isConnected) {
      // On the phone the sheet, not the field: no keyboard comes up on its own.
      (komponist.current?.closest<HTMLElement>(".cw-bar-sheet") ?? felt.current)?.focus({ preventScroll: true });
    }
  }, [tar, komponist, felt]);
}
