// A key held down when the card closes: Enter that accepted, or Esc that closed. The card is gone at the next repeat,
// and the repeats would go on to the editor (a new line per repeat) or to the app's own Esc. They stop here until the
// key is lifted. A new press of the key is the user's, and goes through.
import { useEffect, type RefObject } from "react";

const TASTER = ["Enter", "Escape"];

export function useHoldtTast(kortRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let holdt: string | null = null;
    const ned = (e: KeyboardEvent) => {
      if (!e.repeat) {
        holdt = TASTER.includes(e.key) && e.target instanceof Node && !!kortRef.current?.contains(e.target)
          ? e.key : null;
      } else if (holdt === e.key && !kortRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const opp = (e: KeyboardEvent) => { if (e.key === holdt) holdt = null; };
    const slipp = () => { holdt = null; };
    document.addEventListener("keydown", ned, true);
    document.addEventListener("keyup", opp, true);
    window.addEventListener("blur", slipp);
    return () => {
      document.removeEventListener("keydown", ned, true);
      document.removeEventListener("keyup", opp, true);
      window.removeEventListener("blur", slipp);
    };
  }, [kortRef]);
}
