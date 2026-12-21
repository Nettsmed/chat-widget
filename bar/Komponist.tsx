"use client";
// The field with its hint line: the app's context chip, the text field, and Send (Stop while a stream runs).
import { useLayoutEffect, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { SendIkon, StoppIkon } from "./ikoner";
import type { BarTekster } from "./tekster";
import type { Tolking } from "./types";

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
  strommer: boolean;
  kontekstChip?: ReactNode;
  /** The app's own control in the field row (a mic), before Send. */
  verktoy?: ReactNode;
  visSnarvei: boolean;
  tekster: BarTekster;
  hint: ReactNode;
};

const MAKS_HOYDE = 140;

export function Komponist(p: Props) {
  useLayoutEffect(() => {
    const el = p.feltRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(MAKS_HOYDE, el.scrollHeight)}px`;
  }, [p.tekst, p.feltRef]);
  const tom = !p.tekst.trim();
  return (
    <div className="cw-bar-input">
      {p.hint}
      <div className="cw-bar-composer">
        {p.kontekstChip ? <span className="cw-bar-chip-slot">{p.kontekstChip}</span> : null}
        <span className="cw-bar-field-slot">
          <textarea
            ref={p.feltRef}
            className="cw-bar-field"
            rows={1}
            value={p.tekst}
            placeholder={p.tekster.plassholder}
            aria-label={p.tekster.plassholder}
            enterKeyHint="send"
            onChange={(e) => p.onTekst(e.target.value)}
            onKeyDown={p.onTast}
          />
          {/* A textarea cuts its own placeholder without an ellipsis, so the visible one is drawn here. */}
          <span className="cw-bar-placeholder" aria-hidden="true">{p.tekster.plassholder}</span>
        </span>
        {p.visSnarvei ? <kbd className="cw-bar-key" aria-hidden="true">⌘J</kbd> : null}
        {p.verktoy ? <span className="cw-bar-tool-slot">{p.verktoy}</span> : null}
        {p.strommer ? (
          <button type="button" className="cw-bar-send" data-stopp="true" aria-label={p.tekster.stopp}
            title={p.tekster.stopp} onClick={p.onStopp}><StoppIkon /></button>
        ) : (
          <button type="button" className="cw-bar-send" aria-label={p.tekster.send} title={p.tekster.send}
            disabled={tom} onClick={p.onSend}><SendIkon /></button>
        )}
      </div>
    </div>
  );
}
