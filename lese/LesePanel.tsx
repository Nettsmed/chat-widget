"use client";
// The conversation beside the text: docked on a wide screen, where it moves the page aside, and a sheet on a phone.
import { useLayoutEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { Ark, Startbrikker } from "../klosser/Ark";
import { fokuserFelt } from "../klosser/fokus";
import { Felt, SendEllerStopp } from "../klosser/Felt";
import { ForfraIkon, LukkIkon } from "../klosser/ikoner";
import type { BarSamtale } from "../klosser/samtale";
import { Traad, type RenderData, type RenderTekst } from "../klosser/TraadVisning";
import { useTraadMelding } from "../klosser/useTraadMelding";
import type { KontekstElement } from "../kjerne/types";
import type { LeseRefs } from "./useApent";
import type { LeseTekster } from "./tekster";

type Props = {
  mobil: boolean;
  refs: LeseRefs;
  lukk: () => void;
  forfra: () => void;
  spor: (tekst: string) => boolean;
  provIgjen: (turId: string) => void;
  samtale: BarSamtale;
  tekster: LeseTekster;
  startforslag: readonly string[];
  renderTekst: RenderTekst;
  renderData: RenderData | undefined;
  maksTegn: number;
};

/** What the question was asked about, over the question. */
const sitater = (liste: readonly KontekstElement[]) =>
  liste.map((k) => <blockquote key={k.id} className="cw-lese-sitat">{k.label}</blockquote>);

/** The page gives the docked panel its room, and the lines break anew beside it. */
function useRom(dokket: boolean) {
  useLayoutEffect(() => {
    if (!dokket) return;
    document.documentElement.setAttribute("data-cw-lese", "");
    return () => document.documentElement.removeAttribute("data-cw-lese");
  }, [dokket]);
}

export function LesePanel(p: Props) {
  const { samtale: { traad, strommer, stopp }, tekster, refs, mobil } = p;
  const [tekst, settTekst] = useState("");
  const melding = useTraadMelding(traad, tekster, true);
  const alle = { ...tekster, arkTittel: tekster.tittel };
  useRom(!mobil);
  /** After a press on something that goes away: the field on a computer; on a phone the sheet, so no keyboard comes up. */
  const videre = () => {
    if (document.activeElement === refs.felt.current) return;
    if (mobil) refs.ark.current?.focus({ preventScroll: true });
    else fokuserFelt(refs.felt.current, { preventScroll: true });
  };
  const send = () => { if (p.spor(tekst)) { settTekst(""); videre(); } };
  const onTast = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!e.repeat && p.spor(tekst)) settTekst("");
  };
  const kropp = traad.turer.length > 0 ? (
    <Traad key={traad.id} traad={traad} tekster={alle} provIgjen={(id) => { p.provIgjen(id); videre(); }}
      renderTekst={p.renderTekst} renderData={p.renderData} sendtMed={sitater} />
  ) : (
    <div className="cw-panel-tom">
      <p className="cw-panel-hilsen">{tekster.hilsen}</p>
      <Startbrikker forslag={p.startforslag} felt="" tittel={tekster.forslag} ruller
        velg={(f) => { if (p.spor(f)) videre(); }} />
    </div>
  );
  const komponist = (
    <div className="cw-bar-input">
      <div className="cw-bar-composer">
        <span className="cw-bar-sr" role="status"><span key={melding.nr}>{melding.tekst}</span></span>
        <Felt feltRef={refs.felt} tekst={tekst} onTekst={settTekst} onTast={onTast} tekster={tekster} maksTegn={p.maksTegn} />
        <SendEllerStopp strommer={strommer} tom={!tekst.trim()} onSend={send} tekster={tekster}
          onStopp={() => { stopp(); videre(); }} />
      </div>
      <p className="cw-panel-bunntekst">{tekster.bunntekst}</p>
    </div>
  );
  const forfra: ReactNode = traad.turer.length > 0 ? (
    <button type="button" className="cw-bar-icon" aria-label={tekster.nySamtale} title={tekster.nySamtale}
      onClick={() => { p.forfra(); videre(); }}><ForfraIkon /></button>
  ) : null;
  if (mobil) {
    return <Ark arkRef={refs.ark} tekster={alle} lukk={p.lukk} venstre={null} hoyre={forfra} kropp={kropp} komponist={komponist} />;
  }
  return (
    <aside className="cw-lese-dokk" aria-label={tekster.tittel}>
      <div className="cw-bar-sheet-head">
        <b>{tekster.tittel}</b>
        {forfra ? <div className="cw-bar-head-slot">{forfra}</div> : null}
        <button type="button" className="cw-bar-icon" aria-label={tekster.lukk} title={tekster.lukk} onClick={p.lukk}>
          <LukkIkon />
        </button>
      </div>
      <div className="cw-bar-sheet-body">{kropp}</div>
      <div className="cw-bar-sheet-foot">{komponist}</div>
    </aside>
  );
}
