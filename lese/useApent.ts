"use client";
// The panel, open and closed: where the focus goes, Esc and ⌘J.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { fokuserFelt } from "../klosser/fokus";
import { treffer, useSporring } from "../klosser/useErMobil";

export type LeseRefs = {
  rot: RefObject<HTMLDivElement | null>;
  ark: RefObject<HTMLDivElement | null>;
  /** The panel's field. */
  felt: RefObject<HTMLTextAreaElement | null>;
  /** The field at the foot. */
  fot: RefObject<HTMLInputElement | null>;
};

const erFinger = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/** An open panel stays what it is when the window changes or a phone turns: another one would take the keyboard away. */
export function useApent(refs: LeseRefs, sporring: string) {
  const smal = useSporring(sporring);
  const [flate, settFlate] = useState<"ark" | "dokk" | null>(null);
  const fokuser = useRef<"inn" | "ut" | null>(null);
  const kom = useRef<HTMLElement | null>(null);
  const apne = useCallback(() => {
    fokuser.current = "inn";
    if (document.activeElement instanceof HTMLElement && !refs.rot.current?.contains(document.activeElement)) {
      kom.current = document.activeElement;
    }
    settFlate((f) => f ?? (treffer(sporring) ? "ark" : "dokk"));
    // Open already: no layout effect comes.
    if (refs.felt.current && !erFinger()) fokuserFelt(refs.felt.current, { preventScroll: true });
  }, [refs, sporring]);
  const lukk = useCallback((fokus: "tilbake" | "la-vaere" = "tilbake") => {
    fokuser.current = fokus === "tilbake" ? "ut" : null;
    settFlate(null);
  }, []);
  /** Open as on the page before. A sheet would cover the page the reader just went to. */
  const varApen = useCallback(() => { if (!treffer(sporring)) settFlate("dokk"); }, [sporring]);
  useLayoutEffect(() => {
    const retning = fokuser.current;
    fokuser.current = null;
    if (retning === "inn" && flate === "ark") refs.ark.current?.focus({ preventScroll: true });
    if (retning === "inn" && flate === "dokk") fokuserFelt(refs.felt.current, { preventScroll: true });
    if (retning !== "ut" || flate) return;
    // Back to where the reader came from. With a finger never to a text field: it would open the keyboard.
    const mal = kom.current?.isConnected ? kom.current : refs.fot.current;
    kom.current = null;
    if (!(erFinger() && mal?.matches("input, textarea"))) mal?.focus({ preventScroll: true });
  }, [flate, refs]);
  return { mobil: flate ? flate === "ark" : smal, apen: flate !== null, apne, lukk, varApen };
}

/** Esc closes from inside, and when the focus is nowhere. One pressed in the page's own field or dialog is the page's. */
export function useEsc(apen: boolean, refs: LeseRefs, lukk: () => void) {
  useEffect(() => {
    if (!apen) return;
    const tast = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
      const mal = e.target as Node;
      if (mal !== document.body && !refs.rot.current?.contains(mal)) return;
      e.stopPropagation();
      lukk();
    };
    document.addEventListener("keydown", tast);
    return () => document.removeEventListener("keydown", tast);
  }, [apen, refs, lukk]);
}

/** ⌘J / Ctrl+J opens and closes the panel. On marked text the card takes the key first. */
export function useSnarvei(aktiv: boolean, veksle: () => void) {
  const siste = useRef(veksle);
  siste.current = veksle;
  useEffect(() => {
    if (!aktiv) return;
    const tast = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== "j") return;
      e.preventDefault();
      if (!e.repeat) siste.current();
    };
    document.addEventListener("keydown", tast);
    return () => document.removeEventListener("keydown", tast);
  }, [aktiv]);
}
