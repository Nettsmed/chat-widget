// The card's keys, heard on its own elements. React hears keys on its root, and in an app rooted on `document` that is
// too late to keep one from the app's own `document` listeners: one Esc would close the card and the page behind it.
import { useLayoutEffect, useRef, type RefObject } from "react";

export function useTaster(ref: RefObject<HTMLElement | null>, paaTast: (e: KeyboardEvent) => void) {
  const siste = useRef(paaTast);
  siste.current = paaTast;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tast = (e: KeyboardEvent) => siste.current(e);
    el.addEventListener("keydown", tast);
    return () => el.removeEventListener("keydown", tast);
  }, [ref]);
}
