"use client";
// The context chips leave the field's row when the text needs more than one line, so the text has the whole width.
import { useLayoutEffect, type RefObject } from "react";
import { tilpassHoyde } from "../klosser/Felt";

/** Whether the text takes more than one line beside the chips. No layout (a test's DOM): only a line break counts. */
function trengerFlere(el: HTMLTextAreaElement): boolean {
  if (el.value.includes("\n")) return true;
  const stil = getComputedStyle(el);
  const linje = parseFloat(stil.lineHeight);
  if (!(linje > 0)) return false;
  const luft = (parseFloat(stil.paddingTop) || 0) + (parseFloat(stil.paddingBottom) || 0);
  const for_ = el.style.height;
  el.style.height = "auto";
  const flere = el.scrollHeight - luft > linje * 1.5;
  el.style.height = for_;
  return flere;
}

/**
 * Marks the composer with `data-flere-linjer` (bar.css gives the chips a row of their own). It is always asked as if the
 * chips stood beside the text, so the wider row never makes the answer flip back and forth.
 */
export function useFlereLinjer(
  komponist: RefObject<HTMLElement | null>, feltRef: RefObject<HTMLTextAreaElement | null>, tekst: string, brikker: string,
) {
  useLayoutEffect(() => {
    const komp = komponist.current;
    if (!komp) return;
    const maal = () => {
      const el = feltRef.current;
      if (!el) return;
      const var_ = komp.hasAttribute("data-flere-linjer");
      komp.removeAttribute("data-flere-linjer");
      // In the sheet the chips have a row of their own already.
      const flere = brikker !== "" && !komp.closest(".cw-bar-sheet") && trengerFlere(el);
      komp.toggleAttribute("data-flere-linjer", flere);
      if (flere || var_) tilpassHoyde(el);
    };
    maal();
    if (!brikker || typeof ResizeObserver === "undefined") return;
    let [bredde, ramme] = [komp.clientWidth, 0];
    const ro = new ResizeObserver(() => {
      if (komp.clientWidth === bredde) return;
      bredde = komp.clientWidth;
      cancelAnimationFrame(ramme);
      ramme = requestAnimationFrame(maal);
    });
    ro.observe(komp);
    return () => { ro.disconnect(); cancelAnimationFrame(ramme); };
  }, [komponist, feltRef, tekst, brikker]);
}
