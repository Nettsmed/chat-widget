"use client";
// Where the sheet stands when the keyboard is up or the page is zoomed: in the part of the page that is visible. iOS
// (and Android by default) keep the layout viewport and shrink only `visualViewport`, so a sheet fixed to the bottom
// would end up behind the keyboard, and on a zoomed page partly outside the screen.
import { useLayoutEffect, useState } from "react";

/** A smaller change than this (px) is the browser's own bars moving, not a keyboard. */
export const TASTATUR_MIN_PX = 80;

export type SynligFlate = {
  width: number; height: number; offsetLeft: number; offsetTop: number; scale: number;
};

/** The visible part of the page, px from the layout viewport, and whether a keyboard covers the rest. */
export type Synlig = { left: number; top: number; width: number; height: number; tastatur: boolean };

/** Null when the sheet stands as the CSS says: no keyboard and no zoom. */
export function synligFra(layoutHoyde: number, vv: SynligFlate): Synlig | null {
  const zoomet = vv.scale > 1.01;
  // Pinch zoom shrinks the visible area too: only what is missing at the page's own scale is a keyboard.
  const tastatur = layoutHoyde - vv.height * (zoomet ? vv.scale : 1) >= TASTATUR_MIN_PX;
  if (!tastatur && !zoomet) return null;
  return { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height, tastatur };
}

const lik = (a: Synlig | null, b: Synlig | null) => a === b || (a !== null && b !== null
  && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height && a.tastatur === b.tastatur);

/** The visible area now, followed through `visualViewport`. Null where the browser has none. */
export function useSynlig(): Synlig | null {
  const [synlig, settSynlig] = useState<Synlig | null>(null);
  useLayoutEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    if (!vv) return;
    const les = () => {
      const ny = synligFra(Math.max(window.innerHeight, document.documentElement.clientHeight), vv);
      settSynlig((forrige) => (lik(forrige, ny) ? forrige : ny));
    };
    les();
    vv.addEventListener("resize", les);
    vv.addEventListener("scroll", les);
    return () => {
      vv.removeEventListener("resize", les);
      vv.removeEventListener("scroll", les);
    };
  }, []);
  return synlig;
}
