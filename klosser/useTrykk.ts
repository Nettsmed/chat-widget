"use client";
// The pressed button of a surface, marked `data-trykt` from the finger lands until it lifts, slides off to scroll or drags.
// `:active` comes late or never in iOS Safari and in web views.
import { useEffect, type RefObject } from "react";

const SLIPP = ["pointerup", "pointercancel", "dragstart"] as const;

export function useTrykk(rot: RefObject<HTMLElement | null>, paa: boolean) {
  useEffect(() => {
    const el = rot.current;
    if (!paa || !el) return;
    let trykt: Element | null = null;
    const slipp = () => {
      trykt?.removeAttribute("data-trykt");
      trykt = null;
    };
    const ned = (e: Event) => {
      const knapp = e.target instanceof Element ? e.target.closest("button") : null;
      if (!knapp || !el.contains(knapp) || knapp.matches(":disabled, [aria-disabled='true']")) return;
      slipp();
      trykt = knapp;
      knapp.setAttribute("data-trykt", "");
    };
    el.addEventListener("pointerdown", ned, { passive: true });
    for (const h of SLIPP) document.addEventListener(h, slipp, true);
    return () => {
      el.removeEventListener("pointerdown", ned);
      for (const h of SLIPP) document.removeEventListener(h, slipp, true);
      slipp();
    };
  }, [rot, paa]);
}
