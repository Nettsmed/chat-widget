"use client";
import { useCallback, useSyncExternalStore } from "react";

const ingenting = () => () => {};

/** The media query both `useErMobil` and the pre-hydration style read. */
export const mobilSporring = (bredde: number) => `(max-width: ${bredde - 0.02}px)`;

/**
 * Whether the media query matches, from the first render in the browser. False on the server and while hydrating, so
 * the two agree; React then renders again before the browser paints.
 */
export function useSporring(sporring: string): boolean {
  const abonner = useCallback((endret: () => void) => {
    if (typeof matchMedia !== "function") return () => {};
    const mq = matchMedia(sporring);
    mq.addEventListener("change", endret);
    return () => mq.removeEventListener("change", endret);
  }, [sporring]);
  return useSyncExternalStore(abonner, () => treffer(sporring), () => false);
}

/** The same now, outside a render. */
export const treffer = (sporring: string) => typeof matchMedia === "function" && matchMedia(sporring).matches;

/** True below `bredde` px. */
export const useErMobil = (bredde: number): boolean => useSporring(mobilSporring(bredde));

/** False on the server and while hydrating, true from then on (and from the first render without a server). */
export const useErHydrert = (): boolean => useSyncExternalStore(ingenting, () => true, () => false);
