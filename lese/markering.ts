"use client";
// The reader's marked text: read from the page's selection, kept visible while the card has the focus, and found again
// when an answer points back to it.
import { useEffect, useState, type RefObject } from "react";
import type { InlineMarkering } from "../klosser/inline/types";

const MERKE = "cw-lese";
const MINST = 3;
/** A longer text is not a quote. It would also take the room of the conversation. */
export const MAKS_MARKERT = 1500;

const SKRIVEFELT = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
const element = (n: Node) => (n instanceof Element ? n : n.parentElement);

/** What is marked in `dok`, or null. A mark that starts or ends outside the document, or in a field, is not a quote. */
export function lesMarkering(dok: HTMLElement): InlineMarkering<Range> | null {
  const valg = getSelection();
  if (!valg?.rangeCount || valg.isCollapsed) return null;
  const range = valg.getRangeAt(0).cloneRange();
  const felles = element(range.commonAncestorContainer);
  if (!felles || !dok.contains(felles) || felles.closest(`${SKRIVEFELT}, .cw-inline, .cw-bar`)) return null;
  const tekst = valg.toString().replace(/\s+/g, " ").trim();
  if (tekst.length < MINST || tekst.length > MAKS_MARKERT) return null;
  return { tekst, anker: () => range.getBoundingClientRect(), data: range };
}

/** The selection goes when the card takes the focus, and a finger's is taken away: the text stays marked by this. */
export function visMarkert(range: Range | null): void {
  if (typeof Highlight === "undefined" || typeof CSS === "undefined" || !CSS.highlights) return;
  if (range) CSS.highlights.set(MERKE, new Highlight(range));
  else CSS.highlights.delete(MERKE);
}

export function useMarkering(dokument: RefObject<HTMLElement | null>): InlineMarkering<Range> | null {
  const [markering, sett] = useState<InlineMarkering<Range> | null>(null);
  useEffect(() => {
    const les = () => sett(dokument.current ? lesMarkering(dokument.current) : null);
    document.addEventListener("selectionchange", les);
    return () => {
      document.removeEventListener("selectionchange", les);
      visMarkert(null);
    };
  }, [dokument]);
  return markering;
}

/** The id a link points to, when the page has that place. Any other link is the browser's, or the site's own. */
export function stedILenke(href: string | null | undefined): string | null {
  if (!href?.startsWith("#")) return null;
  try {
    const id = decodeURIComponent(href.slice(1));
    return id && document.getElementById(id) ? id : null;
  } catch {
    return null;
  }
}

/** Shows the place an answer's link points to. The focus goes there too, so a screen reader and Tab go on from it. */
export function visSted(id: string): void {
  const anker = document.getElementById(id);
  if (!anker) return;
  // An empty anchor stands in front of the place it names.
  const el = anker.childNodes.length === 0 && anker.nextElementSibling instanceof HTMLElement ? anker.nextElementSibling : anker;
  const rolig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const egenIndeks = el.hasAttribute("tabindex");
  if (!egenIndeks) el.setAttribute("tabindex", "-1");
  el.scrollIntoView({ block: "center", behavior: rolig ? "auto" : "smooth" });
  el.focus({ preventScroll: true });
  el.classList.add("cw-lese-maal");
  setTimeout(() => el.classList.remove("cw-lese-maal"), 2400);
  if (!egenIndeks) el.addEventListener("blur", () => el.removeAttribute("tabindex"), { once: true });
}
