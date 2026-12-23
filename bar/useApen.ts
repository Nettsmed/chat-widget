"use client";
// Whether the thread (desktop) or the sheet (mobile) shows, where the focus goes when that changes, and the bar's keys.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { fokuserFelt } from "../klosser/fokus";
import { useFokusvakt } from "../klosser/useFokusvakt";

export type BarRefs = {
  /** The bar's root: Esc acts only when the focus is in here. */
  rot: RefObject<HTMLDivElement | null>;
  felt: RefObject<HTMLTextAreaElement | null>;
  ark: RefObject<HTMLDivElement | null>;
  pille: RefObject<HTMLButtonElement | null>;
};

type Valg = {
  /** The width asks for the mobile form now. */
  smal: boolean;
  refs: BarRefs;
  snarveier: boolean;
  onApenEndret: ((apen: boolean) => void) | undefined;
  /** With a conversation store: the mobile sheet was open when the bar mounted (a new layout, the same sheet). */
  startApen?: boolean | undefined;
  /** The conversation is a page: nothing closes it. */
  fast?: boolean;
};

/** On the desktop the caret stays where it is. */
function fokuserBarfelt(felt: HTMLTextAreaElement | null, mobil: boolean) {
  if (mobil) fokuserFelt(felt, { preventScroll: true });
  else felt?.focus({ preventScroll: false });
}

/**
 * `fokuser` is ⌘J and the pill (opens, focus in the field); `apne` opens without raising the keyboard. `mobil` is the
 * form the bar has: an open sheet stays one when the phone turns past the breakpoint, and the form follows the width
 * once it closes. iOS keeps reporting a keyboard that is gone when a field goes away with the focus in it.
 */
export function useApen({ smal, refs, snarveier, onApenEndret, startApen, fast = false }: Valg) {
  const [mobil, settMobil] = useState(smal);
  const [apen, settApen] = useState(startApen ?? !smal);
  // Into the mobile layout the bar is a pill. Set while rendering, so no frame shows an open sheet.
  if (smal !== mobil && !(mobil && apen)) {
    settMobil(smal);
    if (smal) settApen(false);
  }
  useApenVarsel(apen, mobil, onApenEndret, startApen === true && smal);
  const skalFokusere = useRef(false);
  const apne = useCallback(() => settApen(true), []);
  const fokuser = useCallback(() => {
    skalFokusere.current = true;
    settApen(true);
    fokuserBarfelt(refs.felt.current, mobil);
  }, [mobil, refs]);
  const lukk = useCallback(() => { if (!fast) settApen(false); }, [fast]);
  useSnarveier(fokuser, lukk, snarveier, refs.rot);
  useFokusflyt(mobil && apen, skalFokusere, refs);
  useFokusvakt(mobil, refs);
  useLayoutEffect(() => {
    if (apen && skalFokusere.current) fokuserBarfelt(refs.felt.current, mobil);
    skalFokusere.current = false;
  }, [apen, mobil, refs]);
  return { mobil, apen, apne, fokuser, lukk };
}

/** The dialog takes the focus when it opens. When it closes the pill gets it, or in a wide window the bar. */
function useFokusflyt(arkApent: boolean, skalFokusere: RefObject<boolean>, refs: BarRefs) {
  const varApent = useRef(false);
  useLayoutEffect(() => {
    const ingen = !document.activeElement || document.activeElement === document.body;
    if (arkApent && !varApent.current && !skalFokusere.current) refs.ark.current?.focus({ preventScroll: true });
    // Only when the focus went down with the sheet: an app that has moved it somewhere else keeps it there.
    const mal = refs.pille.current ?? refs.rot.current;
    if (!arkApent && varApent.current && ingen) mal?.focus({ preventScroll: true });
    varApent.current = arkApent;
  }, [arkApent, refs, skalFokusere]);
}

/**
 * Tells the app (`onApenEndret`) when `apen` changes, never on mount. The mobile switch closes the bar right after
 * hydration; that close is not reported while the app has heard nothing yet. The latest callback is held in a ref.
 */
function useApenVarsel(
  apen: boolean, mobil: boolean, onApenEndret: ((apen: boolean) => void) | undefined, apentVedStart = false,
) {
  const varsle = useRef(onApenEndret);
  varsle.current = onApenEndret;
  const sist = useRef(apen);
  const varslet = useRef(false);
  // A sheet that starts open is news at mount: the app has heard nothing about it.
  useEffect(() => {
    if (!apentVedStart) return;
    varslet.current = true;
    varsle.current?.(true);
  }, [apentVedStart]);
  useEffect(() => {
    if (sist.current === apen) return;
    sist.current = apen;
    if (!varslet.current && !apen && mobil) return;
    varslet.current = true;
    varsle.current?.(apen);
  }, [apen, mobil]);
}

/**
 * ⌘J / Ctrl+J focuses the bar from anywhere; Esc hides the thread (or closes the sheet) when the focus is inside the
 * bar, so closing the app's own popover leaves the thread alone. `aktiv` false binds nothing.
 */
function useSnarveier(fokuser: () => void, skjul: () => void, aktiv: boolean, rot: RefObject<HTMLElement | null>) {
  const siste = useRef({ fokuser, skjul });
  siste.current = { fokuser, skjul };
  useEffect(() => {
    if (!aktiv) return;
    const tast = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        siste.current.fokuser();
      } else if (e.key === "Escape" && rot.current?.contains(document.activeElement)) siste.current.skjul();
    };
    document.addEventListener("keydown", tast);
    return () => document.removeEventListener("keydown", tast);
  }, [aktiv, rot]);
}
