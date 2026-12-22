"use client";
// The guest panel: a button in the corner of a public site that opens a conversation. A panel on a computer, the shared
// sheet on a phone. It has no commands, no context and no background jobs: those are the dashboard bar's.
import {
  useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject,
} from "react";
import { STANDARD_GRENSER } from "../kjerne/rute";
import type { BarTur } from "../kjerne/traad";
import type { Send } from "../kjerne/types";
import { Ark, Startbrikker, type Startforslag } from "../klosser/Ark";
import { Felt, SendEllerStopp } from "../klosser/Felt";
import { fokuserFelt } from "../klosser/fokus";
import { LukkIkon } from "../klosser/ikoner";
import { Traad, type RenderData, type RenderTekst } from "../klosser/TraadVisning";
import { mobilSporring, treffer, useSporring } from "../klosser/useErMobil";
import { useFokusvakt } from "../klosser/useFokusvakt";
import { useSynlig } from "../klosser/tastatur";
import { useTraadMelding } from "../klosser/useTraadMelding";
import { MessageText } from "../src/MessageText";
import { ForfraIkon, SnakkIkon } from "./ikoner";
import type { PanelTekster } from "./tekster";
import { useGjestesamtale, type Kobling } from "./useGjestesamtale";

/** What happened, for the site's own statistics. Never what was written. */
export type PanelHendelse = "apnet" | "spurt" | "svart" | "feilet";

export type GjestePanelProps = {
  /** The site's chat route (`{ url: "/api/chat" }`), or a `send` of the site's own. */
  kobling: Kobling | Send<null>;
  /** Every text. Start from `PANEL_NORSK` or `PANEL_ENGELSK` and add what this assistant says about itself. */
  tekster: PanelTekster;
  /** The language of the texts (BCP 47), so a screen reader says them right. */
  sprak: string;
  /** Questions to start with. A press asks it. */
  startforslag?: readonly Startforslag[];
  /** The key the conversation is kept under in this tab. One per language if the site has several. `false`: not kept. */
  lagring?: string | false;
  /** Below this width (px) the panel is a sheet. Default 640. */
  mobilBredde?: number;
  /** The most characters in one question. Default 2,000. */
  maksTegn?: number;
  /** Draws an answer's text instead of the package's markdown. */
  renderTekst?: RenderTekst;
  /** Draws `data` parts. Without it they are not shown. */
  renderData?: RenderData;
  onHendelse?: (hendelse: PanelHendelse) => void;
  className?: string;
};

type Refs = {
  rot: RefObject<HTMLDivElement | null>;
  ark: RefObject<HTMLDivElement | null>;
  felt: RefObject<HTMLTextAreaElement | null>;
  knapp: RefObject<HTMLButtonElement | null>;
};

/** Narrow, or a phone on its side: the panel would have no room for both the answer and the keyboard. */
const arkSporring = (bredde: number) => `${mobilSporring(bredde)}, (max-height: 479.98px) and (pointer: coarse)`;

/** A link to the site itself stays in the tab; any other opens a new one. */
const standardTekst: RenderTekst = (tekst) => (
  <MessageText text={tekst} tone="bot" sameOriginTarget="_top"
    {...(typeof location === "undefined" ? {} : { parentHost: location.host })} />
);

/** Open and closed, and where the focus goes: into the field on a computer, to the sheet on a phone (no keyboard over
 * the greeting), and back to the button. */
function useApent(refs: Refs, sporring: string, varsle: (h: PanelHendelse) => void) {
  const mobil = useSporring(sporring);
  const [apen, settApen] = useState(false);
  const fokuser = useRef<"inn" | "ut" | null>(null);
  const apne = useCallback(() => { fokuser.current = "inn"; settApen(true); varsle("apnet"); }, [varsle]);
  const lukk = useCallback(() => { fokuser.current = "ut"; settApen(false); }, []);
  /** Open as on the page before: the focus stays where the new page has it. A sheet would cover that page. */
  const varApen = useCallback(() => { if (!treffer(sporring)) settApen(true); }, [sporring]);
  useLayoutEffect(() => {
    if (fokuser.current === "inn" && apen) {
      if (mobil) refs.ark.current?.focus({ preventScroll: true });
      else fokuserFelt(refs.felt.current, { preventScroll: true });
    }
    if (fokuser.current === "ut" && !apen) refs.knapp.current?.focus({ preventScroll: true });
    fokuser.current = null;
  }, [apen, mobil, refs]);
  return { mobil, apen, apne, lukk, varApen };
}

/** Tells the site how the newest answer ended, once. Silent about answers from before this page. */
function useUtfall(tur: BarTur | undefined, varsle: (h: PanelHendelse) => void) {
  const venter = useRef<string | null>(null);
  const { id, tilstand } = tur ?? {};
  useEffect(() => {
    if (!id) return;
    if (tilstand === "venter" || tilstand === "strommer") venter.current = id;
    else if (venter.current === id) {
      venter.current = null;
      if (tilstand !== "stoppet") varsle(tilstand === "ferdig" ? "svart" : "feilet");
    }
  }, [id, tilstand, varsle]);
}

export function GjestePanel(props: GjestePanelProps) {
  const { tekster } = props;
  const refs: Refs = useRef({
    rot: useRef<HTMLDivElement>(null), ark: useRef<HTMLDivElement>(null), felt: useRef<HTMLTextAreaElement>(null),
    knapp: useRef<HTMLButtonElement>(null),
  }).current;
  const siste = useRef(props.onHendelse);
  siste.current = props.onHendelse;
  const varsle = useCallback((h: PanelHendelse) => siste.current?.(h), []);
  const { mobil, apen, apne, lukk, varApen } = useApent(refs, arkSporring(props.mobilBredde ?? 640), varsle);
  const samtale = useGjestesamtale({
    kobling: props.kobling, tekster, apen, varApen,
    nokkel: props.lagring === false ? null : `cw-panel:${props.lagring ?? "samtale"}`,
  });
  const { traad, strommer, sporr, stopp } = samtale;
  const [tekst, settTekst] = useState("");
  const arkTekster = { ...tekster, arkTittel: tekster.tittel };
  const melding = useTraadMelding(traad, tekster, apen);
  useFokusvakt(mobil, refs);
  useUtfall(traad.turer.at(-1), varsle);

  /** After a press on something that goes away: the field on a computer; on a phone the sheet, so no keyboard comes up. */
  const fokuserVidere = () => {
    if (document.activeElement === refs.felt.current) return;
    if (mobil) refs.ark.current?.focus({ preventScroll: true });
    else fokuserFelt(refs.felt.current, { preventScroll: true });
  };
  const spor = (sporsmal: string): boolean => {
    if (!sporsmal.trim() || !sporr(sporsmal.trim())) return false;
    varsle("spurt");
    return true;
  };
  const send = () => { if (spor(tekst)) { settTekst(""); fokuserVidere(); } };
  const onTast = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!e.repeat && spor(tekst)) settTekst("");
  };
  const paaEsc = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented || e.nativeEvent.isComposing) return;
    e.stopPropagation();
    lukk();
  };

  const kropp = traad.turer.length > 0 ? (
    <Traad key={traad.id} traad={traad} tekster={arkTekster} provIgjen={samtale.provIgjen}
      renderTekst={props.renderTekst ?? standardTekst} renderData={props.renderData} />
  ) : (
    <div className="cw-panel-tom">
      <p className="cw-panel-hilsen">{tekster.hilsen}</p>
      <Startbrikker forslag={props.startforslag ?? []} felt="" tittel={tekster.forslag}
        velg={(f) => { if (spor(f)) fokuserVidere(); }} />
    </div>
  );
  const komponist = (
    <div className="cw-bar-input">
      <div className="cw-bar-composer">
        <span className="cw-bar-sr" role="status"><span key={melding.nr}>{melding.tekst}</span></span>
        <Felt feltRef={refs.felt} tekst={tekst} onTekst={settTekst} onTast={onTast} tekster={tekster}
          maksTegn={Math.min(props.maksTegn ?? 2000, STANDARD_GRENSER.tegnPerMelding)} />
        <SendEllerStopp strommer={strommer} tom={!tekst.trim()} onSend={send} tekster={tekster}
          onStopp={() => { stopp(); fokuserVidere(); }} />
      </div>
      <p className="cw-panel-bunntekst">{tekster.bunntekst}</p>
    </div>
  );
  const forfra = traad.turer.length > 0 ? (
    <button type="button" className="cw-bar-icon" aria-label={tekster.nySamtale} title={tekster.nySamtale}
      onClick={() => { samtale.forfra(); fokuserVidere(); }}><ForfraIkon /></button>
  ) : null;

  return (
    <div ref={refs.rot} lang={props.sprak} data-flate={mobil ? "mobil" : "desktop"} tabIndex={-1} onKeyDown={paaEsc}
      className={["cw-bar", "cw-panel", props.className].filter(Boolean).join(" ")}>
      {apen && mobil ? (
        <Ark arkRef={refs.ark} tekster={arkTekster} lukk={lukk} venstre={null} hoyre={forfra} kropp={kropp}
          komponist={komponist} />
      ) : null}
      {apen && !mobil ? (
        <Boks tekster={arkTekster} lukk={lukk} forfra={forfra} kropp={kropp} komponist={komponist} />
      ) : null}
      {/* The answer came while the panel was closed: said once, where the visitor is. */}
      <span className="cw-bar-sr" role="status">
        {!apen && samtale.nytt ? `${tekster.tittel}: ${tekster.svarKlart}` : ""}
      </span>
      {apen ? null : (
        <button ref={refs.knapp} type="button" className="cw-panel-knapp" aria-haspopup="dialog" onClick={apne}
          data-nytt={samtale.nytt ? "true" : undefined}>
          <SnakkIkon />
          <span>{tekster.knapp}{samtale.nytt ? <span className="cw-bar-sr">, {tekster.svarKlart}</span> : null}</span>
        </button>
      )}
    </div>
  );
}

type BoksProps = {
  tekster: { arkTittel: string; lukk: string };
  lukk: () => void;
  forfra: ReactNode;
  kropp: ReactNode;
  komponist: ReactNode;
};

/** The panel on a computer. Not modal: the visitor can go on reading and using the page beside it. */
function Boks({ tekster, lukk, forfra, kropp, komponist }: BoksProps) {
  const synlig = useSynlig();
  // A tablet's keyboard lies over the page: the panel stands in what is left.
  const plass = synlig?.tastatur ? {
    top: `${synlig.top + 10}px`, bottom: "auto", height: `${synlig.height - 20}px`,
  } : undefined;
  return (
    <div className="cw-panel-boks" role="dialog" aria-label={tekster.arkTittel} style={plass}>
      <div className="cw-bar-sheet-head">
        <b>{tekster.arkTittel}</b>
        {forfra ? <div className="cw-bar-head-slot">{forfra}</div> : null}
        <button type="button" className="cw-bar-icon" aria-label={tekster.lukk} title={tekster.lukk} onClick={lukk}>
          <LukkIkon />
        </button>
      </div>
      <div className="cw-bar-sheet-body">{kropp}</div>
      <div className="cw-bar-sheet-foot">{komponist}</div>
    </div>
  );
}
