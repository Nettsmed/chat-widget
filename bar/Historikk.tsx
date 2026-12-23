"use client";
// Where the bar shows earlier conversations: in a box over the field, in the phone's sheet, or beside the conversation on
// a page. The list is the shared one (`klosser/historikk/`).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { HistorikkIkon, NyIkon } from "../klosser/ikoner";
import { Historikkliste } from "../klosser/historikk/Historikkliste";
import { useHistorikk, type HistorikkKilde } from "../klosser/historikk/useHistorikk";
import type { BarSamtale } from "../klosser/samtale";
import { treffer, useSporring } from "../klosser/useErMobil";
import type { BarTekster } from "./tekster";

/** From here the list stands beside the conversation on a page. */
const FAST = "(min-width: 1100px)";

export type HistorikkFlate = "fast" | "flate" | "boks";

type Valg = {
  kilde: HistorikkKilde | undefined;
  side: boolean;
  mobil: boolean;
  /** The sheet is open, or it is not a phone: a closed sheet shows nothing. */
  vises: boolean;
  samtale: BarSamtale;
  tekster: BarTekster;
  feltRef: RefObject<HTMLTextAreaElement | null>;
};

const INGEN: HistorikkKilde = { hent: () => Promise.resolve([]), apne: () => {}, ny: () => {} };

/** `null` without a source. `liste` is drawn where `flate` says, and `knapper` by the field or in the sheet's head. */
export function useBarHistorikk({ kilde, side, mobil, vises, samtale, tekster, feltRef }: Valg) {
  const bred = useSporring(FAST);
  const flate: HistorikkFlate = side && bred ? "fast" : side || mobil ? "flate" : "boks";
  const [bedt, settBedt] = useState(false);
  const apen = kilde !== undefined && (flate === "fast" || (bedt && vises));
  const { traad, strommer } = samtale;
  const styring = useHistorikk(kilde ?? INGEN, apen, `${traad.id ?? ""}:${traad.turer.length}:${strommer}`);
  const knapp = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const boks = useRef<HTMLDivElement>(null);
  // A question was asked, or another conversation came: that is what the user looks at now.
  const vist = `${traad.id ?? ""}:${traad.turer.length}`;
  const [forrige, settForrige] = useState(vist);
  if (vist !== forrige) settForrige(vist);
  if (bedt && (!vises || vist !== forrige)) settBedt(false);

  /** With a finger the field is left alone: it would open the keyboard over the conversation. */
  const tilFeltet = useCallback(() => {
    if (!treffer("(pointer: coarse)")) feltRef.current?.focus({ preventScroll: true });
  }, [feltRef]);
  const valgt = useCallback(() => { settBedt(false); tilFeltet(); }, [tilFeltet]);
  const lukk = useCallback(() => { settBedt(false); knapp.current?.focus({ preventScroll: true }); }, []);

  useLayoutEffect(() => { if (bedt && flate !== "fast") liste.current?.focus({ preventScroll: true }); }, [bedt, flate]);
  useEffect(() => {
    if (!apen || flate !== "boks") return;
    const utenfor = (e: PointerEvent) => {
      const mal = e.target as Node;
      if (!boks.current?.contains(mal) && !knapp.current?.contains(mal)) settBedt(false);
    };
    document.addEventListener("pointerdown", utenfor, true);
    return () => document.removeEventListener("pointerdown", utenfor, true);
  }, [apen, flate]);
  if (!kilde) return null;

  const nySamtale = () => { kilde.ny(); valgt(); };
  // Esc closes the list and nothing under it: not the thread, the sheet or what the app has on the key.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || flate === "fast" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    lukk();
  };
  const innhold = apen ? (
    <Historikkliste listeRef={liste} styring={styring} aktivId={traad.id} kanSlettes={kilde.slett !== undefined}
      tekster={tekster} valgt={valgt} />
  ) : null;
  const nyKnapp = (
    <button type="button" className="cw-bar-icon" aria-label={tekster.nySamtale} title={tekster.nySamtale}
      onClick={nySamtale}><NyIkon /></button>
  );
  const listeKnapp = (
    <button ref={knapp} type="button" className="cw-bar-icon" aria-label={tekster.historikk} title={tekster.historikk}
      aria-expanded={apen} onClick={() => (bedt ? lukk() : settBedt(true))}><HistorikkIkon /></button>
  );
  return {
    flate, apen, nyKnapp, listeKnapp,
    /** On a page: beside the conversation. */
    fast: flate === "fast" ? (
      <aside className="cw-hist-fast" aria-label={tekster.historikk}>
        <div className="cw-hist-topp">
          <button type="button" className="cw-hist-knapp" onClick={nySamtale}><NyIkon />{tekster.nySamtale}</button>
        </div>
        {innhold}
      </aside>
    ) : null,
    /** In place of the conversation, on a narrow page and in the sheet. */
    iStedet: flate === "flate" && apen ? <div className="cw-hist-flate" role="region" aria-label={tekster.historikk} onKeyDown={onKeyDown}>{innhold}</div> : null,
    /** Over the field, in the bar. */
    boks: flate === "boks" && apen ? (
      <div ref={boks} className="cw-hist-boks" role="dialog" aria-label={tekster.historikk} onKeyDown={onKeyDown}>
        {innhold}
      </div>
    ) : null,
  };
}
