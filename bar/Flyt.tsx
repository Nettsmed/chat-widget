"use client";
// Desktop, `traadKort`: what stands over the field (the thread's card, the pills) floats over the page, so the bar takes
// no more room than its field however long the conversation is (docs/bar-contract.md § Looks an app chooses).
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

export type TraadKort = {
  /** The app's own first in the row over the thread, and its buttons before the bar's. */
  hode?: ReactNode;
  verktoy?: ReactNode;
  /** What stands in the card's place while the conversation is hidden: the app's way back to it. */
  skjult?: ReactNode;
  /** The card's corner and shadow, CSS values; without them the bar's own tokens. */
  radius?: string;
  skygge?: string;
  /** How much of the page over the bar is covered, in px, whenever it changes; 0 when nothing is. */
  onHoyde?: (px: number) => void;
};

/** The app's corner and shadow on the card. */
export const kortStil = ({ radius, skygge }: TraadKort): CSSProperties => ({
  ...(radius ? { borderRadius: radius } : {}), ...(skygge ? { boxShadow: skygge } : {}),
});

export function Flyt({ kort, children }: { kort: TraadKort; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const meld = useRef(kort.onHoyde);
  useEffect(() => { meld.current = kort.onHoyde; });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => meld.current?.(el.offsetHeight));
    ro.observe(el);
    return () => {
      ro.disconnect();
      meld.current?.(0);
    };
  }, []);
  return <div ref={ref} className="cw-bar-flyt">{children}</div>;
}
