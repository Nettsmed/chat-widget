"use client";
// The field with its hint line: the app's context chip, the text field, and Send (Stop while a stream runs).
import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Felt, SendEllerStopp } from "../klosser/Felt";
import { useFlereLinjer } from "./useFlereLinjer";
import { useOpptaksfokus } from "./useOpptaksfokus";
import { fokuserFelt } from "../klosser/fokus";
import { ikkeGjenta } from "../klosser/tast";
import { KontekstBrikker } from "./KontekstBrikker";
import { useKontekstMelding } from "./kontekst";
import type { BarTekster } from "./tekster";
import type { KontekstElement } from "../kjerne/types";
import type { Tolking } from "./types";
import type { TraadMelding } from "../klosser/useTraadMelding";

/** What the last command run gave, shown in the hint line until the next keystroke. */
export type Utfall =
  | { ok: true; melding: string; angre?: (() => Promise<void>) | undefined }
  | { ok: false; feil: string };

type HintProps = {
  lesning: Tolking;
  utfall: Utfall | null;
  venter: boolean;
  tekster: BarTekster;
  angre: () => void;
  /** The app is recording: a reading of half a sentence is not an error yet. */
  opptak: boolean;
  /** Neither key does anything now, so the hint promises none. */
  utenTaster: boolean;
};

/** While the app records: the words so far, and the app's controls. `taster`: the app takes Enter and ⌘⏎ itself. */
export type BarOpptak = { tekst: ReactNode; rad: ReactNode; taster?: boolean };

/** The hint line: the command's description, the error, or nothing. */
export function Hint({ lesning, utfall, venter, tekster, angre, opptak, utenTaster }: HintProps) {
  let innhold: ReactNode = null;
  let slag: string = lesning.slag;
  if (utfall?.ok === false) [innhold, slag] = [utfall.feil, "feil"];
  else if (utfall) {
    slag = "utfall";
    innhold = (
      <>
        <span>{utfall.melding}</span>
        {utfall.angre ? <button type="button" className="cw-bar-link" onClick={angre}>{tekster.angre}</button> : null}
      </>
    );
  } else if (venter) innhold = tekster.venterPaSvar;
  else if (lesning.slag === "grep") {
    innhold = utenTaster ? lesning.beskrivelse : (
      <>
        <span>⏎ {lesning.beskrivelse}</span>
        <span className="cw-bar-hint-side"><kbd className="cw-bar-key">⌘⏎</kbd> {tekster.sporAi}</span>
      </>
    );
  } else if (lesning.slag === "feil") {
    innhold = lesning.feil;
    if (lesning.mangler || opptak) slag = "mangler";
  } else if (lesning.slag === "ai" && lesning.nestenKommando) innhold = tekster.nestenKommando;
  return (
    <div className="cw-bar-hint" data-slag={slag} aria-live="polite" hidden={innhold === null}>{innhold}</div>
  );
}

type Props = {
  feltRef: RefObject<HTMLTextAreaElement | null>;
  tekst: string;
  onTekst: (tekst: string) => void;
  onTast: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  onStopp: () => void;
  /** A click in the field. */
  onFeltKlikk?: (() => void) | undefined;
  strommer: boolean;
  kontekstChip?: ReactNode;
  /** The app's context chips, one per item, and what ✕ and Backspace ask the app to remove. */
  kontekstListe?: readonly KontekstElement[] | undefined;
  onFjernKontekst?: ((id: string) => void) | undefined;
  /** The app's own control in the field row (a mic), before Send. */
  verktoy?: ReactNode;
  /** The app's own control first in the field row, before the text. */
  start?: ReactNode;
  opptak?: BarOpptak | undefined;
  /** Send shows only when there is something to send. */
  skjulTomSend?: boolean | undefined;
  /** The composer's own corner and shadow (`arkFelt`). */
  stil?: CSSProperties | undefined;
  visSnarvei: boolean;
  tekster: BarTekster;
  hint: ReactNode;
  /** A box over the field (earlier conversations). */
  boks?: ReactNode;
  /** What a screen reader hears of the thread: the status of a running answer, then the finished answer. */
  traadMelding: TraadMelding;
};

/** One shared empty list, so an app without chips gives the hooks below the same value on every render. */
const INGEN: readonly KontekstElement[] = [];

export function Komponist(p: Props) {
  const komponist = useRef<HTMLDivElement>(null);
  const [apen, settApen] = useState(false);
  useOpptaksfokus(komponist, p.feltRef, !!p.opptak);
  const liste = p.kontekstListe ?? INGEN;
  useFlereLinjer(komponist, p.feltRef, p.tekst, liste.map((k) => k.kort ?? k.label).join("\u0001"));
  const melding = useKontekstMelding(liste, p.tekster);
  const fokus = {
    felt: () => fokuserFelt(p.feltRef.current, { preventScroll: true }),
    komponist: () => komponist.current?.focus({ preventScroll: true }),
    feltHarFokus: () => document.activeElement === p.feltRef.current,
  };
  return (
    <div className="cw-bar-input">
      {p.boks}
      {p.hint}
      <div ref={komponist} className="cw-bar-composer" tabIndex={p.kontekstListe ? -1 : undefined}
        data-kontekst-apen={apen && liste.length > 0 ? "true" : undefined} style={p.stil}
        data-skjul-tom-send={p.skjulTomSend ? "" : undefined} data-opptak={p.opptak ? "" : undefined}>
        <KontekstBrikker chip={p.kontekstChip} liste={liste} onFjern={p.onFjernKontekst} tekster={p.tekster}
          fokus={fokus} apen={apen} settApen={settApen} />
        {/* Always here, also before its first text: a live region that arrives with its text is not announced. Not
            atomic: a new chip message or answer is read alone, not together with the other one. */}
        <span className="cw-bar-sr" role="status" aria-atomic="false">
          {p.kontekstListe ? <span key={`k${melding.nr}`}>{melding.tekst}</span> : null}
          <span key={`t${p.traadMelding.nr}`} data-traad="">{p.traadMelding.tekst}</span>
        </span>
        {/* Hidden while the app records, never unmounted: an open menu or a choice in the app's control is kept. */}
        {p.start ? <span className="cw-bar-tool-slot" hidden={!!p.opptak}>{p.start}</span> : null}
        <Felt feltRef={p.feltRef} tekst={p.tekst} onTekst={p.onTekst} onTast={p.onTast} tekster={p.tekster}
          onKlikk={p.onFeltKlikk} over={p.opptak ? p.opptak.tekst ?? null : undefined} />
        {p.visSnarvei && !p.opptak ? <kbd className="cw-bar-key" aria-hidden="true">⌘J</kbd> : null}
        {p.verktoy ? <span className="cw-bar-tool-slot" hidden={!!p.opptak}>{p.verktoy}</span> : null}
        {p.opptak ? <span className="cw-bar-opptak" onKeyDown={ikkeGjenta}>{p.opptak.rad}</span> : null}
        {p.opptak && !p.strommer ? null : (
          <SendEllerStopp strommer={p.strommer} tom={!p.tekst.trim()} onSend={p.onSend} onStopp={p.onStopp}
            tekster={p.tekster} />
        )}
      </div>
    </div>
  );
}
