"use client";
import { useCallback, useSyncExternalStore } from "react";

const ingenting = () => () => {};

/** The media query both `useErMobil` and the pre-hydration style read. */
export const mobilSporring = (bredde: number) => `(max-width: ${bredde - 0.02}px)`;

/**
 * True below `bredde` px, from the first render in the browser. False on the server and while hydrating, so the two
 * agree; React then renders again before the browser paints.
 */
export function useErMobil(bredde: number): boolean {
  const abonner = useCallback((endret: () => void) => {
    if (typeof matchMedia !== "function") return () => {};
    const mq = matchMedia(mobilSporring(bredde));
    mq.addEventListener("change", endret);
    return () => mq.removeEventListener("change", endret);
  }, [bredde]);
  const les = () => typeof matchMedia === "function" && matchMedia(mobilSporring(bredde)).matches;
  return useSyncExternalStore(abonner, les, () => false);
}

/** False on the server and while hydrating, true from then on (and from the first render without a server). */
export const useErHydrert = (): boolean => useSyncExternalStore(ingenting, () => true, () => false);
