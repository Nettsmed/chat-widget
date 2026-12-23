"use client";
// The field at the foot of the window, over the text it is about. It steps aside for an open panel, and for the part of
// the page that must have the foot to itself (the signing of an agreement).
import { useEffect, useRef, useState, type FormEvent, type Ref, type RefObject } from "react";
import { SendIkon } from "../klosser/ikoner";

const BREDEST = 620;
const MARG = 16;

/** Over the middle of the document, wherever the page has put it. */
function usePlass(dokument: RefObject<HTMLElement | null>, vises: boolean) {
  const [plass, settPlass] = useState<{ left: number; width: number } | null>(null);
  // Not a layout effect: the document is around this component, and its ref is set after those have run.
  useEffect(() => {
    const el = dokument.current;
    if (!el || !vises) return;
    const mal = () => {
      const r = el.getBoundingClientRect();
      const [venstre, hoyre] = [Math.max(MARG, r.left), Math.min(document.documentElement.clientWidth - MARG, r.right)];
      const width = Math.min(BREDEST, hoyre - venstre);
      const ny = { left: Math.round(venstre + (hoyre - venstre - width) / 2), width: Math.round(width) };
      settPlass((p) => (p && p.left === ny.left && p.width === ny.width ? p : ny));
    };
    mal();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mal);
    ro?.observe(el);
    ro?.observe(document.documentElement);
    addEventListener("resize", mal);
    return () => {
      ro?.disconnect();
      removeEventListener("resize", mal);
    };
  }, [dokument, vises]);
  return plass;
}

function useIBildet(velger: string | undefined): boolean {
  const [iBildet, sett] = useState(false);
  useEffect(() => {
    const el = velger ? document.querySelector(velger) : null;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => sett(e.at(-1)?.isIntersecting ?? false));
    io.observe(el);
    return () => {
      io.disconnect();
      sett(false);
    };
  }, [velger]);
  return iBildet;
}

type Props = {
  dokument: RefObject<HTMLElement | null>;
  tekster: { plassholder: string; send: string; tittel: string };
  /** The panel is open. */
  skjult: boolean;
  /** A selector: while that element is in view, the field is gone. */
  viker: string | undefined;
  visSnarvei: boolean;
  maksTegn: number;
  /** With a question, or empty: only open the panel. False keeps the text. */
  send: (tekst: string) => boolean;
  feltRef: Ref<HTMLInputElement>;
};

export function LeseFelt({ dokument, tekster, skjult, viker, visSnarvei, maksTegn, send, feltRef }: Props) {
  const [tekst, settTekst] = useState("");
  const borte = useIBildet(viker) || skjult;
  const plass = usePlass(dokument, !borte);
  const komponerer = useRef(false);
  const paSend = (e: FormEvent) => {
    e.preventDefault();
    if (!komponerer.current && send(tekst.trim())) settTekst("");
  };
  return (
    <form className="cw-lese-felt" role="search" aria-label={tekster.tittel} onSubmit={paSend} inert={borte}
      data-borte={borte || !plass ? "true" : undefined} style={plass ?? undefined}>
      <input ref={feltRef} value={tekst} maxLength={maksTegn} placeholder={tekster.plassholder}
        aria-label={tekster.plassholder} autoComplete="off" enterKeyHint="send"
        onCompositionStart={() => { komponerer.current = true; }}
        onCompositionEnd={() => { komponerer.current = false; }}
        onChange={(e) => settTekst(e.target.value)} />
      {visSnarvei ? <kbd className="cw-lese-tast" aria-hidden="true">⌘J</kbd> : null}
      <button type="submit" className="cw-lese-send" aria-label={tekster.send} title={tekster.send}><SendIkon /></button>
    </form>
  );
}
