"use client";
// The conversation beside the text: docked on a wide screen, where it moves the page aside, and a sheet on a phone.
import {
  useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject,
} from "react";
import { Ark, Startbrikker } from "../klosser/Ark";
import { fokuserFelt } from "../klosser/fokus";
import { Felt, SendEllerStopp } from "../klosser/Felt";
import { LukkIkon } from "../klosser/ikoner";
import type { BarSamtale } from "../klosser/samtale";
import { Traad, type RenderTekst } from "../klosser/TraadVisning";
import { useTraadMelding } from "../klosser/useTraadMelding";
import { ForfraIkon } from "../panel/ikoner";
import type { KontekstElement } from "../kjerne/types";
import type { LeseTekster } from "./tekster";

type Props = {
  apen: boolean;
  mobil: boolean;
  lukk: () => void;
  forfra: () => void;
  samtale: BarSamtale;
  tekster: LeseTekster;
  startforslag: readonly string[];
  tegn: RenderTekst;
  arkRef: RefObject<HTMLDivElement | null>;
  feltRef: RefObject<HTMLTextAreaElement | null>;
};

/** The quote a question was asked about, over the question. */
const sitat = (liste: readonly KontekstElement[]) =>
  liste.map((k) => <blockquote key={k.id} className="cw-lese-sitat">{k.label}</blockquote>);

export function LesePanel(p: Props) {
  const { samtale, tekster, feltRef, arkRef, mobil, apen } = p;
  const { traad, strommer } = samtale;
  const [tekst, settTekst] = useState("");
  const rot = useRef<HTMLDivElement>(null);
  const melding = useTraadMelding(traad, tekster, apen);
  const alle = { ...tekster, arkTittel: tekster.tittel };
  const videre = () => {
    if (mobil) arkRef.current?.focus({ preventScroll: true });
    else fokuserFelt(feltRef.current, { preventScroll: true });
  };
  const spor = (s: string) => !!s.trim() && samtale.sporr(s.trim());
  const send = () => { if (spor(tekst)) { settTekst(""); videre(); } };
  const onTast = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!e.repeat && spor(tekst)) settTekst("");
  };
  useLayoutEffect(() => {
    if (!apen) return;
    if (mobil) arkRef.current?.focus({ preventScroll: true });
    else fokuserFelt(feltRef.current, { preventScroll: true });
  }, [apen, mobil, arkRef, feltRef]);
  // Docked: the page gives it room, and lines break anew beside it.
  useLayoutEffect(() => {
    if (!apen || mobil) return;
    document.documentElement.setAttribute("data-cw-lese", "");
    return () => document.documentElement.removeAttribute("data-cw-lese");
  }, [apen, mobil]);
  const { lukk } = p;
  useEffect(() => {
    if (!apen) return;
    const tast = (e: globalThis.KeyboardEvent) => {
      const mal = e.target as Node;
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
      if (mal !== document.body && !rot.current?.contains(mal)) return;
      lukk();
    };
    document.addEventListener("keydown", tast);
    return () => document.removeEventListener("keydown", tast);
  }, [apen, lukk]);
  if (!apen) return null;

  const kropp = traad.turer.length > 0 ? (
    <Traad key={traad.id} traad={traad} tekster={alle} provIgjen={(id) => { samtale.provIgjen(id); videre(); }}
      renderTekst={p.tegn} sendtMed={sitat} />
  ) : (
    <div className="cw-panel-tom">
      <p className="cw-panel-hilsen">{tekster.hilsen}</p>
      <Startbrikker forslag={p.startforslag} felt="" tittel={tekster.forslag} ruller
        velg={(f) => { if (spor(f)) videre(); }} />
    </div>
  );
  const komponist = (
    <div className="cw-bar-input">
      <div className="cw-bar-composer">
        <span className="cw-bar-sr" role="status"><span key={melding.nr}>{melding.tekst}</span></span>
        <Felt feltRef={feltRef} tekst={tekst} onTekst={settTekst} onTast={onTast} tekster={tekster} maksTegn={1500} />
        <SendEllerStopp strommer={strommer} tom={!tekst.trim()} onSend={send} tekster={tekster}
          onStopp={() => { samtale.stopp(); videre(); }} />
      </div>
      <p className="cw-panel-bunntekst">{tekster.bunntekst}</p>
    </div>
  );
  const forfra: ReactNode = traad.turer.length > 0 ? (
    <button type="button" className="cw-bar-icon" aria-label={tekster.nySamtale} title={tekster.nySamtale}
      onClick={() => { p.forfra(); videre(); }}><ForfraIkon /></button>
  ) : null;
  return (
    <div ref={rot} className="cw-bar cw-panel cw-lese" data-flate={mobil ? "mobil" : "desktop"}>
      {mobil ? (
        <Ark arkRef={arkRef} tekster={alle} lukk={lukk} venstre={null} hoyre={forfra} kropp={kropp} komponist={komponist} />
      ) : (
        <aside className="cw-lese-dokk" aria-label={tekster.tittel}>
          <div className="cw-bar-sheet-head">
            <b>{tekster.tittel}</b>
            {forfra ? <div className="cw-bar-head-slot">{forfra}</div> : null}
            <button type="button" className="cw-bar-icon" aria-label={tekster.lukk} title={tekster.lukk} onClick={lukk}>
              <LukkIkon />
            </button>
          </div>
          <div className="cw-bar-sheet-body">{kropp}</div>
          <div className="cw-bar-sheet-foot">{komponist}</div>
        </aside>
      )}
    </div>
  );
}
