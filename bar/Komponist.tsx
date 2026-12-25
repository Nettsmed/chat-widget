"use client";
// The field with its hint line: the app's context chip, the text field, and Send (Stop while a stream runs).
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Felt, SendEllerStopp } from "../klosser/Felt";
import { fokuserFelt } from "../klosser/fokus";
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
};

/** The hint line: the command's description, the error, or nothing. */
export function Hint({ lesning, utfall, venter, tekster, angre }: HintProps) {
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
    innhold = (
      <>
        <span>⏎ {lesning.beskrivelse}</span>
        <span className="cw-bar-hint-side"><kbd className="cw-bar-key">⌘⏎</kbd> {tekster.sporAi}</span>
      </>
    );
  } else if (lesning.slag === "feil") innhold = lesning.feil;
  else if (lesning.slag === "ai" && lesning.nestenKommando) innhold = tekster.nestenKommando;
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
  const liste = p.kontekstListe ?? INGEN;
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
        data-kontekst-apen={apen && liste.length > 0 ? "true" : undefined}>
        <KontekstBrikker chip={p.kontekstChip} liste={liste} onFjern={p.onFjernKontekst} tekster={p.tekster}
          fokus={fokus} apen={apen} settApen={settApen} />
        {/* Always here, also before its first text: a live region that arrives with its text is not announced. Not
            atomic: a new chip message or answer is read alone, not together with the other one. */}
        <span className="cw-bar-sr" role="status" aria-atomic="false">
          {p.kontekstListe ? <span key={`k${melding.nr}`}>{melding.tekst}</span> : null}
          <span key={`t${p.traadMelding.nr}`} data-traad="">{p.traadMelding.tekst}</span>
        </span>
        <Felt feltRef={p.feltRef} tekst={p.tekst} onTekst={p.onTekst} onTast={p.onTast} tekster={p.tekster}
          onKlikk={p.onFeltKlikk} />
        {p.visSnarvei ? <kbd className="cw-bar-key" aria-hidden="true">⌘J</kbd> : null}
        {p.verktoy ? <span className="cw-bar-tool-slot">{p.verktoy}</span> : null}
        <SendEllerStopp strommer={p.strommer} tom={!p.tekst.trim()} onSend={p.onSend} onStopp={p.onStopp}
          tekster={p.tekster} />
      </div>
    </div>
  );
}
