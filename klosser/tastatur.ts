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

/**
 * Largest growth (px) that can be Safari's own bar left out of the count. Measured on iPhone 17, iOS 27.2: that error
 * is 100 (411 to 511), and the step out of the passing height of a phone that turns is 171 (240 to 411).
 */
const SAFARIS_BAR_MAKS_PX = 120;

/**
 * Most (px) the sheet stays short of the reported height in all, should a turn come in steps no larger than that bar.
 * Measured on iOS 26.5 and 27.2: from the emoji keyboard to letters and then that error is up to 187 (87 + 100), and
 * the phone turned to portrait is at least 263 (iPhone SE, 55 to 318; iPhone 17, 122 to 411).
 */
const HOLD_MAKS_PX = 220;

/**
 * iOS 27 sometimes leaves Safari's own bar out of the count, some time after the right height, and the field would
 * follow it down behind that bar. So while someone types, a sheet that has made room for the keyboard keeps to it when
 * the height grows by no more than that bar; `vekst` is counted from the height reported before. If the growth was
 * real, the price is a strip of empty sheet above the keys. A phone that turns reports a passing height that is far
 * too small first, and leaving that one is a bigger step.
 */
function holdHoyde(forrige: Synlig | null, ny: Synlig | null, skriver: boolean, vekst: number): Synlig | null {
  const vokste = forrige?.tastatur && ny?.tastatur && ny.width === forrige.width && ny.height > forrige.height;
  const hold = vokste && vekst <= SAFARIS_BAR_MAKS_PX && ny.height - forrige.height <= HOLD_MAKS_PX;
  return skriver && hold ? { ...ny, height: forrige.height } : ny;
}

const FELT_I_ARKET = ".cw-bar-sheet :is(textarea, input)";

const lik = (a: Synlig | null, b: Synlig | null) => a === b || (a !== null && b !== null
  && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height && a.tastatur === b.tastatur);

/** The visible area now, followed through `visualViewport`. Null where the browser has none. */
export function useSynlig(): Synlig | null {
  const [synlig, settSynlig] = useState<Synlig | null>(null);
  useLayoutEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    if (!vv) return;
    let [meldt, venter] = [vv.height, 0];
    const les = () => {
      const vekst = vv.height - meldt;
      meldt = vv.height;
      const ny = synligFra(Math.max(window.innerHeight, document.documentElement.clientHeight), vv);
      const skriver = document.activeElement?.matches(FELT_I_ARKET) ?? false;
      settSynlig((forrige) => {
        const neste = holdHoyde(forrige, ny, skriver, vekst);
        return lik(forrige, neste) ? forrige : neste;
      });
    };
    // The next field, if any, has the focus only after this event.
    const sluttet = () => {
      clearTimeout(venter);
      venter = window.setTimeout(les);
    };
    les();
    vv.addEventListener("resize", les);
    vv.addEventListener("scroll", les);
    document.addEventListener("focusout", sluttet);
    return () => {
      vv.removeEventListener("resize", les);
      vv.removeEventListener("scroll", les);
      document.removeEventListener("focusout", sluttet);
      clearTimeout(venter);
    };
  }, []);
  return synlig;
}
