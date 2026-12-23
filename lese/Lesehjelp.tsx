"use client";
// The reading format (docs/lese.md), for a document someone reads: a field at the foot, the answer about marked text in a
// card by the text, and a panel to ask on in. It never changes the document.
import {
  useCallback, useImperativeHandle, useMemo, useRef, useState, type MouseEvent, type ReactNode, type Ref, type RefObject,
} from "react";
import { Inline } from "../klosser/inline/Inline";
import {
  FRI_HANDLING, type InlineBestilling, type InlineEkstra, type InlineHandling, type InlineSend,
} from "../klosser/inline/types";
import { useGjestesamtale, type Kobling } from "../klosser/gjest/useGjestesamtale";
import type { RenderData } from "../klosser/TraadVisning";
import { mobilSporring } from "../klosser/useErMobil";
import { useFokusvakt } from "../klosser/useFokusvakt";
import { nyId } from "../kjerne/id";
import { erAktiv } from "../kjerne/traad";
import type { KontekstElement, Send } from "../kjerne/types";
import { MessageText } from "../src/MessageText";
import { LeseFelt } from "./LeseFelt";
import { LesePanel } from "./LesePanel";
import { stedILenke, useMarkering, visMarkert, visSted } from "./markering";
import type { LeseTekster } from "./tekster";
import { useApent, useEsc, useSnarvei, type LeseRefs } from "./useApent";

/** A question about marked text, ready to press. `sporsmal` is what is sent, and what the panel shows. */
export type LeseHandling = { id: string; navn: string; sporsmal: string };

/** What happened, for the site's own statistics. Never what was written. `spurt` is also a question asked again. */
export type LeseHendelse = "apnet" | "spurt" | "spurt-markert";

export type LesehjelpHandle = {
  apne(): void;
  lukk(): void;
  /** What ⌘J does without marked text. */
  veksle(): void;
  /** Opens the panel and asks. False while an answer runs: the panel opens, and nothing is sent. */
  sporr(tekst: string): boolean;
  /** Closes the panel and forgets the conversation, here and in the tab. For a site's log out. */
  glem(): void;
};

export type LesehjelpProps = {
  /**
   * The document: what can be marked, and what the field stands over. It must be positioned (`position: relative`), and
   * `Lesehjelp` must be inside it: the card is placed by it and scrolls with it.
   */
  dokument: RefObject<HTMLElement | null>;
  /** The site's chat route (`{ url: "/api/chat" }`), or a `send` of the site's own. */
  kobling: Kobling | Send<null>;
  /** Every text. Start from `LESE_NORSK` or `LESE_ENGELSK` and add what this assistant says about itself. */
  tekster: LeseTekster;
  /** The language of the texts (BCP 47), so a screen reader says them right. */
  sprak: string;
  /** Buttons on the card, beside the free question. */
  handlinger: readonly LeseHandling[];
  /** Questions to start with in the panel. A press asks it. */
  startforslag?: readonly string[];
  /** The key the conversation is kept under in this tab: one per document or language. `false`: not kept. */
  lagring?: string | false;
  /**
   * Who the conversation belongs to, on a page that learns it after it is shown (an opaque id, never a name): it is kept
   * under `lagring` and this. When it comes, the panel stays as it is and what was asked so far goes with it. Another
   * owner, or none again, gets a new and empty panel.
   */
  eier?: string | undefined;
  /** A selector in the document: the text's own column, when the document is wider than it. The field stands over it. */
  spalte?: string;
  /** A selector: while that element is in view, the field at the foot is gone (the signing of an agreement). */
  viker?: string;
  /** Below this width (px) the panel is a sheet. Default 760. */
  mobilBredde?: number;
  /** The most characters in one question. Default 1,500. */
  maksTegn?: number;
  /** False: no ⌘J, for a page that uses it for something else. Default true. */
  snarveier?: boolean;
  /** Draws an answer's text in place of the package's markdown, in the card and in the panel. */
  renderTekst?: (tekst: string) => ReactNode;
  /** Draws `data` parts in the panel. Without it they are not shown. */
  renderData?: RenderData;
  onHendelse?: (hendelse: LeseHendelse) => void;
  ref?: Ref<LesehjelpHandle>;
};

/** Narrow, or a phone on its side: a panel beside the text would leave no room for either. */
const arkSporring = (bredde: number) => `${mobilSporring(bredde)}, (max-height: 479.98px) and (pointer: coarse)`;

const fyll = (mal: string, sitat: string, sporsmal: string) =>
  mal.replace(/\{sitat\}|\{sporsmal\}/g, (n) => (n === "{sitat}" ? sitat : sporsmal));

/** Goes up when the panel is no longer the same reader's: not when a reader without an owner gets one. */
function useLeser(eier: string | undefined): number {
  const [leser, settLeser] = useState({ eier, nr: 0 });
  if (leser.eier === eier) return leser.nr;
  const nr = leser.eier === undefined ? leser.nr : leser.nr + 1;
  settLeser({ eier, nr });
  return nr;
}

/** One conversation per document and reader: another document is another panel, never the same one under a new name. */
export function Lesehjelp(props: LesehjelpProps) {
  const { lagring = "samtale", eier } = props;
  const leser = useLeser(eier);
  const nokkel = lagring === false ? null : `cw-lese:${lagring}${eier === undefined ? "" : `:${eier}`}`;
  return <Innhold key={`${leser}:${lagring}`} {...props} nokkel={nokkel} />;
}

type Innholdsprops = LesehjelpProps & { nokkel: string | null };

/** The card's own stream, and what «ask more» does: the question and its answer become a turn in the panel. */
function useKort(p: Innholdsprops, samtale: ReturnType<typeof useGjestesamtale>, apne: () => void) {
  const { handlinger, tekster } = p;
  const { lager, send } = samtale;
  const sporsmal = useCallback((b: InlineBestilling<Range>) => (
    b.handling === FRI_HANDLING ? b.instruks ?? "" : handlinger.find((h) => h.id === b.handling)?.sporsmal ?? ""
  ), [handlinger]);
  const sitat = (tekst: string): KontekstElement[] => [{ id: "sitat", label: tekst }];
  const kortSend: InlineSend<Range> = useCallback((b, signal) =>
    send({ tekst: sporsmal(b), historikk: [], kontekstListe: sitat(b.markering.tekst) }, null, signal), [send, sporsmal]);
  const ekstra: InlineEkstra<Range>[] = useMemo(() => [{
    id: "videre", navn: tekster.sporVidere, gjelder: "forklaring", hoved: true,
    kjor: (f) => {
      const { valgt } = lager.les();
      const { turer } = lager.traad(valgt);
      if (turer.some(erAktiv)) return { ok: false, feil: tekster.opptatt };
      lager.leggInn([{ id: valgt, lest: true, traad: { id: valgt, turer: [...turer, {
        id: nyId("tur"), sporsmal: sporsmal(f.bestilling), kontekst: sitat(f.markering.tekst), statuser: [],
        tekst: f.tekst, data: [], tilstand: "ferdig", start: Date.now(),
      }] } }]);
      apne();
      return { ok: true, melding: "" };
    },
  }], [lager, sporsmal, tekster, apne]);
  const valg = useMemo<InlineHandling[]>(
    () => handlinger.map(({ id, navn }) => ({ id, navn, slag: "forklaring" })), [handlinger]);
  return { kortSend, ekstra, valg };
}

function Innhold(p: Innholdsprops) {
  const { tekster, dokument } = p;
  const refs: LeseRefs = useRef({
    rot: useRef<HTMLDivElement>(null), ark: useRef<HTMLDivElement>(null), felt: useRef<HTMLTextAreaElement>(null),
    fot: useRef<HTMLInputElement>(null),
  }).current;
  const hendelse = useRef(p.onHendelse);
  hendelse.current = p.onHendelse;
  const bredde = p.mobilBredde ?? 760;
  const maksTegn = p.maksTegn ?? 1500;
  const { mobil, apen, apne: apneFlate, lukk, varApen } = useApent(refs, arkSporring(bredde));
  const apne = useCallback(() => { apneFlate(); hendelse.current?.("apnet"); }, [apneFlate]);
  const lukkOgTilbake = useCallback(() => lukk(), [lukk]);
  useEsc(apen, refs, lukkOgTilbake);
  useSnarvei(p.snarveier !== false, () => (apen ? lukk() : apne()));
  useFokusvakt(mobil, refs);

  const medKontekst = (tekst: string, k: readonly KontekstElement[]) =>
    fyll(tekster.omSitat, k.map((x) => x.label).join(" "), tekst);
  const samtale = useGjestesamtale({ kobling: p.kobling, tekster, apen, varApen, nokkel: p.nokkel, medKontekst });
  const markering = useMarkering(dokument);
  const [kortApent, settKortApent] = useState(false);
  const { kortSend, ekstra, valg } = useKort(p, samtale, apne);
  const meldtSend: InlineSend<Range> = (b, signal) => { hendelse.current?.("spurt-markert"); return kortSend(b, signal); };

  const { sporr, glem } = samtale;
  const spor = useCallback((sporsmal: string): boolean => {
    if (!sporsmal.trim() || !sporr(sporsmal.trim())) return false;
    hendelse.current?.("spurt");
    return true;
  }, [sporr]);
  const provIgjen = (id: string) => { samtale.provIgjen(id); hendelse.current?.("spurt"); };
  useImperativeHandle(p.ref, () => ({
    apne, lukk: lukkOgTilbake, veksle: () => (apen ? lukk() : apne()),
    sporr: (t) => { apne(); return spor(t); },
    glem: () => { lukk("la-vaere"); glem(); },
  }), [apne, apen, lukk, lukkOgTilbake, spor, glem]);

  /** A link to a place on the page goes there. On a phone the sheet lies over it, and closes first. */
  const paLenke = (e: MouseEvent) => {
    const id = stedILenke((e.target as Element).closest("a")?.getAttribute("href"));
    if (!id) return;
    e.preventDefault();
    if (mobil && apen) lukk("la-vaere");
    // After the sheet has let go of the page's scroll.
    setTimeout(() => visSted(id), mobil && apen ? 60 : 0);
  };
  const tegn = (tekst: string): ReactNode => (p.renderTekst ? p.renderTekst(tekst) : (
    <MessageText text={tekst} tone="bot" sameOriginTarget="_top" imageLabel={tekster.bilde}
      {...(typeof location === "undefined" ? {} : { parentHost: location.host })} />
  ));
  return (
    <div onClick={paLenke} lang={p.sprak} className="cw-lese-lag">
      <Inline className="cw-lese-kort" markering={markering} handlinger={valg} friSlag="forklaring" send={meldtSend}
        ekstra={ekstra} godta={() => ({ ok: false, feil: "" })} tekster={tekster.kort} mobilBredde={bredde}
        snarveier={p.snarveier !== false} tegnForklaring={(t) => <div className="cw-bar-svar">{tegn(t)}</div>}
        onApenEndret={(a, { markering: m }) => { settKortApent(a); visMarkert(a ? m.data : null); }} />
      <LeseFelt dokument={dokument} spalte={p.spalte} tekster={tekster} skjult={apen || kortApent} viker={p.viker} maksTegn={maksTegn} feltRef={refs.fot}
        visSnarvei={p.snarveier !== false}
        send={(t) => { apne(); return t === "" || spor(t); }} />
      <div ref={refs.rot} className="cw-bar cw-panel cw-lese" data-flate={mobil ? "mobil" : "desktop"} tabIndex={-1}>
        {apen ? (
          <LesePanel mobil={mobil} refs={refs} lukk={lukkOgTilbake} forfra={samtale.forfra} spor={spor}
            provIgjen={provIgjen} samtale={samtale} tekster={tekster} startforslag={p.startforslag ?? []}
            renderTekst={(t) => tegn(t)} renderData={p.renderData} maksTegn={maksTegn} />
        ) : null}
      </div>
    </div>
  );
}
