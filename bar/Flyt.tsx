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
  /** The card's surface, a CSS value; without it `--surface`. For a bar that stands on a surface of its own. */
  flate?: string;
  /** Air between the bar and what floats over it, and how far in from the bar's sides it stands, in px (0 and 12). */
  luft?: number;
  innrykk?: number;
  /** How much of the page over the bar is covered, in px, whenever it changes; 0 when nothing is. */
  onHoyde?: (px: number) => void;
};

/** The app's corner and shadow on the card. */
export const kortStil = ({ radius, skygge, flate }: TraadKort): CSSProperties => ({
  ...(radius ? { borderRadius: radius } : {}), ...(skygge ? { boxShadow: skygge } : {}),
  ...(flate ? { background: flate } : {}),
});

export function Flyt({ kort, children }: { kort: TraadKort; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { luft = 0, innrykk } = kort;
  const meld = useRef(kort.onHoyde);
  useEffect(() => { meld.current = kort.onHoyde; });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => meld.current?.(el.offsetHeight && el.offsetHeight + luft));
    ro.observe(el);
    return () => {
      ro.disconnect();
      meld.current?.(0);
    };
  }, [luft]);
  const stil: CSSProperties = {
    ...(luft ? { bottom: `calc(100% + ${luft}px)` } : {}),
    ...(innrykk === undefined ? {} : { left: innrykk, right: innrykk }),
  };
  return <div ref={ref} className="cw-bar-flyt" style={stil}>{children}</div>;
}
