"use client";
// The reading format, a prototype (TSK-22683): the answer about marked text in a card by the text, and a panel to ask
// on in. It never changes the document.
import {
  useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject,
} from "react";
import { AiInline } from "../bar/inline/AiInline";
import { FRI_HANDLING, type InlineEkstra, type InlineMarkering, type InlineSend } from "../bar/inline/types";
import { nyId } from "../kjerne/id";
import { lagSamtaleLager } from "../kjerne/samtaler";
import type { KontekstElement, Send } from "../kjerne/types";
import { MessageText } from "../src/MessageText";
import { useErMobil } from "../klosser/useErMobil";
import { useLagerSamtale } from "../klosser/useLagerSamtale";
import { LesePanel } from "./LesePanel";
import type { LeseTekster } from "./tekster";

/** A question ready to press. `sporsmal` is what is sent, and what the panel shows when the reader asks on. */
export type LeseHandling = { id: string; navn: string; sporsmal: string };
export type LesehjelpHandle = { apne(): void; veksle(): void; sporr(tekst: string): void };

type Props = {
  dokument: RefObject<HTMLElement | null>;
  /** One route for the card and the panel. The marked text comes as `kontekstListe[0]`. */
  send: Send<null>;
  handlinger: readonly LeseHandling[];
  startforslag: readonly string[];
  tekster: LeseTekster;
  /** Where in the document marked text stands, for the answer to point back to. */
  sted: (range: Range) => string;
  tegn?: (tekst: string) => ReactNode;
  onApen?: (apen: boolean) => void;
  ref?: Ref<LesehjelpHandle>;
};

const MAKS_MARKERT = 1500;
const SMAL = 760;

function lesMarkering(dok: HTMLElement): InlineMarkering<Range> | null {
  const valg = getSelection();
  if (!valg?.rangeCount || valg.isCollapsed) return null;
  const range = valg.getRangeAt(0).cloneRange();
  if (!dok.contains(range.commonAncestorContainer)) return null;
  const tekst = range.toString().replace(/\s+/g, " ").trim();
  if (tekst.length < 3 || tekst.length > MAKS_MARKERT) return null;
  return { tekst, anker: () => range.getBoundingClientRect(), data: range };
}

/** The text stays marked while the card has the focus, and on a phone after the finger has let go. */
function visMarkert(range: Range | null) {
  if (typeof Highlight === "undefined" || !CSS.highlights) return;
  if (range) CSS.highlights.set("cw-lese", new Highlight(range));
  else CSS.highlights.delete("cw-lese");
}

function useMarkering(dokument: RefObject<HTMLElement | null>) {
  const [markering, sett] = useState<InlineMarkering<Range> | null>(null);
  useEffect(() => {
    const les = () => { if (dokument.current) sett(lesMarkering(dokument.current)); };
    document.addEventListener("selectionchange", les);
    return () => { document.removeEventListener("selectionchange", les); visMarkert(null); };
  }, [dokument]);
  return markering;
}

const standardTegn = (t: string): ReactNode => <MessageText text={t} tone="bot" sameOriginTarget="_top" />;

export function Lesehjelp({ dokument, send, handlinger, startforslag, tekster, sted, tegn = standardTegn, onApen, ref }: Props) {
  const markering = useMarkering(dokument);
  const mobil = useErMobil(SMAL);
  const [apen, settApen] = useState(false);
  const arkRef = useRef<HTMLDivElement>(null);
  const feltRef = useRef<HTMLTextAreaElement>(null);
  const [lager] = useState(() => lagSamtaleLager());
  const samtale = useLagerSamtale(lager, { send, kontekst: null, feilUtenSlutt: tekster.brutt })!;
  useEffect(() => () => lager.avslutt(), [lager]);
  const melde = useRef(onApen);
  melde.current = onApen;
  useEffect(() => { melde.current?.(apen); }, [apen]);
  const lukk = useCallback(() => settApen(false), []);
  const { sporr } = samtale;
  useImperativeHandle(ref, () => ({
    apne: () => settApen(true),
    veksle: () => settApen((a) => !a),
    sporr: (t) => { settApen(true); sporr(t); },
  }), [sporr]);

  const sitat = useCallback((m: InlineMarkering<Range>): KontekstElement[] =>
    [{ id: sted(m.data), label: m.tekst }], [sted]);
  const sporsmal = useCallback((b: { handling: string; instruks?: string }) =>
    (b.handling === FRI_HANDLING ? b.instruks ?? "" : handlinger.find((h) => h.id === b.handling)?.sporsmal ?? ""),
  [handlinger]);
  const kortSend: InlineSend<Range> = useCallback((b, signal) =>
    send({ tekst: sporsmal(b), historikk: [], kontekstListe: sitat(b.markering) }, null, signal), [send, sporsmal, sitat]);
  const ekstra: InlineEkstra<Range>[] = useMemo(() => [{
    id: "videre", navn: tekster.sporVidere, gjelder: "forklaring", hoved: true,
    kjor: (f) => {
      const { valgt } = lager.les();
      const { turer } = lager.traad(valgt);
      if (turer.some((t) => t.tilstand === "venter" || t.tilstand === "strommer")) {
        settApen(true);
        return { ok: false, feil: tekster.opptatt };
      }
      lager.leggInn([{ id: valgt, lest: true, traad: { id: valgt, turer: [...turer, {
        id: nyId("tur"), sporsmal: sporsmal(f.bestilling), kontekst: sitat(f.markering), statuser: [], tekst: f.tekst, data: [],
        tilstand: "ferdig", start: Date.now(),
      }] } }]);
      settApen(true);
      return { ok: true, melding: "" };
    },
  }], [lager, sitat, sporsmal, tekster]);

  return (
    <>
      <AiInline className="cw-lese-kort" markering={markering} ekstra={ekstra} send={kortSend} friSlag="forklaring"
        handlinger={handlinger.map((h) => ({ id: h.id, navn: h.navn, slag: "forklaring" as const }))}
        godta={() => ({ ok: false, feil: "" })} tekster={tekster.kort} mobilBredde={SMAL}
        tegnForklaring={(t) => <div className="cw-bar-svar">{tegn(t)}</div>}
        onApenEndret={(a, { markering: m }) => visMarkert(a ? m.data : null)} />
      <LesePanel apen={apen} mobil={mobil} lukk={lukk} samtale={samtale} tekster={tekster} startforslag={startforslag}
        forfra={() => lager.fjern(lager.les().valgt)} tegn={(t) => tegn(t)} arkRef={arkRef} feltRef={feltRef} />
    </>
  );
}
