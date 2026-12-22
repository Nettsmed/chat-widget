"use client";
// `@nettsmed/chat-widget/kjerne/react`: the core's state as React hooks, for a format of the app's own. The bar and the
// guest panel use the same ones.
export { useLagerSamtale as useSamtale } from "./useLagerSamtale";
export { useStaINederst, type StaINederst } from "./useStaINederst";
export { useTraadMelding as useSvarMelding, type TraadMelding as SvarMelding } from "./useTraadMelding";
export type { BarSamtale as VistSamtale } from "./samtale";
