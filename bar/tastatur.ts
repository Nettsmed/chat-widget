"use client";
// The sheet above the on-screen keyboard. iOS (and Android by default) keep the layout viewport and shrink only
// `visualViewport`, so a sheet fixed to the bottom would end up behind the keyboard.
import { useLayoutEffect, useState } from "react";

/** A smaller change than this (px) is the browser's own bars moving, not a keyboard. */
export const TASTATUR_MIN_PX = 80;

export type SynligFlate = { height: number; offsetTop: number; scale?: number };

/** What the keyboard covers (`bunn`) and how far the visible area is scrolled down (`topp`), px. Null: no keyboard. */
export type Tastatur = { bunn: number; topp: number };

export function tastaturFra(layoutHoyde: number, vv: SynligFlate): Tastatur | null {
  // Pinch zoom shrinks the visual viewport too.
  if ((vv.scale ?? 1) > 1.01) return null;
  if (layoutHoyde - vv.height < TASTATUR_MIN_PX) return null;
  return {
    bunn: Math.max(0, Math.round(layoutHoyde - vv.height - vv.offsetTop)),
    topp: Math.max(0, Math.round(vv.offsetTop)),
  };
}

const lik = (a: Tastatur | null, b: Tastatur | null) => a === b || (a?.bunn === b?.bunn && a?.topp === b?.topp);

/** The keyboard now, followed through `visualViewport`. Null where the browser has none. */
export function useTastatur(): Tastatur | null {
  const [tastatur, settTastatur] = useState<Tastatur | null>(null);
  useLayoutEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    if (!vv) return;
    const les = () => {
      const ny = tastaturFra(window.innerHeight, vv);
      settTastatur((forrige) => (lik(forrige, ny) ? forrige : ny));
    };
    les();
    vv.addEventListener("resize", les);
    vv.addEventListener("scroll", les);
    return () => {
      vv.removeEventListener("resize", les);
      vv.removeEventListener("scroll", les);
    };
  }, []);
  return tastatur;
}
