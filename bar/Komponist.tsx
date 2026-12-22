"use client";
// The field with its hint line: the app's context chip, the text field, and Send (Stop while a stream runs).
import {
  useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject,
} from "react";
import { fokuserFelt, merkBrukt } from "./fokus";
import { KontekstBrikker } from "./KontekstBrikker";
import { useKontekstMelding } from "./kontekst";
import { SendIkon, StoppIkon } from "./ikoner";
import type { BarTekster } from "./tekster";
import type { KontekstElement, Tolking } from "./types";
import type { TraadMelding } from "./useTraadMelding";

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
  /** The app's context chips, one per item, and what ✕ and Backspace ask the app to remove. */
  kontekstListe?: readonly KontekstElement[] | undefined;
  onFjernKontekst?: ((id: string) => void) | undefined;
  /** The app's own control in the field row (a mic), before Send. */
  verktoy?: ReactNode;
  visSnarvei: boolean;
  tekster: BarTekster;
  hint: ReactNode;
  /** What a screen reader hears of the thread: the status of a running answer, then the finished answer. */
  traadMelding: TraadMelding;
};

const MAKS_HOYDE = 140;

/**
 * Lets the field scroll only when it has more text than room. `scrollHeight` is a whole number while a line is 22.4px, so
 * a field that fits can be a fraction too low, and `overflow: auto` then draws a scrollbar beside one line of text.
 */
function settRull(el: HTMLTextAreaElement) {
  el.style.overflowY = el.scrollHeight > el.clientHeight + 1 ? "auto" : "hidden";
}

/** Gives the field the height of its text, measured again when a new width breaks the lines anew (a turned phone). */
function useFeltHoyde(feltRef: Props["feltRef"], tekst: string) {
  const tilpass = useCallback(() => {
    const el = feltRef.current;
    if (!el) return;
    // Measured without a scrollbar: one takes width, and the lines would break as if it were to stay.
    el.style.overflowY = "hidden";
    el.style.height = "auto";
    el.style.height = `${Math.min(MAKS_HOYDE, el.scrollHeight)}px`;
    settRull(el);
  }, [feltRef]);
  useLayoutEffect(tilpass, [tekst, tilpass]);
  useLayoutEffect(() => {
    const el = feltRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let [bredde, ramme] = [el.clientWidth, 0];
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(ramme);
      const nyBredde = el.clientWidth !== bredde;
      bredde = el.clientWidth;
      // In the next frame: a new height set from here makes the browser report an error on the window. The same width with
      // a new height is a sheet that gave the field less room (`max-height`): only the scrolling is read again.
      ramme = requestAnimationFrame(nyBredde ? tilpass : () => settRull(el));
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(ramme);
    };
  }, [feltRef, tilpass]);
}

/** One shared empty list, so an app without chips gives the hooks below the same value on every render. */
const INGEN: readonly KontekstElement[] = [];

export function Komponist(p: Props) {
  useFeltHoyde(p.feltRef, p.tekst);
  const tom = !p.tekst.trim();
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
        <span className="cw-bar-field-slot">
          <textarea
            ref={p.feltRef}
            className="cw-bar-field"
            rows={1}
            value={p.tekst}
            placeholder={p.tekster.plassholder}
            aria-label={p.tekster.plassholder}
            enterKeyHint="send"
            onFocus={(e) => merkBrukt(e.target)}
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
