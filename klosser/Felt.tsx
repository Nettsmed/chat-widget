"use client";
// The text field that grows with its text, and Send (Stop while an answer runs).
import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { merkBrukt } from "./fokus";
import { SendIkon, StoppIkon } from "./ikoner";
import type { FeltTekster } from "./tekster";

type FeltRef = RefObject<HTMLTextAreaElement | null>;

const MAKS_HOYDE = 140;

/**
 * Lets the field scroll only when it has more text than room. `scrollHeight` is a whole number while a line is 22.4px, so
 * a field that fits can be a fraction too low, and `overflow: auto` then draws a scrollbar beside one line of text.
 */
function settRull(el: HTMLTextAreaElement) {
  el.style.overflowY = el.scrollHeight > el.clientHeight + 1 ? "auto" : "hidden";
}

/** Gives the field the height of its text. */
export function tilpassHoyde(el: HTMLTextAreaElement) {
  // Measured without a scrollbar: one takes width, and the lines would break as if it were to stay.
  el.style.overflowY = "hidden";
  el.style.height = "auto";
  el.style.height = `${Math.min(MAKS_HOYDE, el.scrollHeight)}px`;
  settRull(el);
}

/** Keeps the field at the height of its text, measured again when a new width breaks the lines anew (a turned phone). */
function useFeltHoyde(feltRef: FeltRef, tekst: string) {
  const tilpass = useCallback(() => {
    if (feltRef.current) tilpassHoyde(feltRef.current);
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

type FeltProps = {
  feltRef: FeltRef;
  tekst: string;
  onTekst: (tekst: string) => void;
  onTast: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  tekster: FeltTekster;
  /** The most characters it takes, for a server that refuses longer ones. */
  maksTegn?: number | undefined;
  /** A click in the field, not the focus alone: for a format that shows its conversation again on it. */
  onKlikk?: (() => void) | undefined;
  /** Drawn over the text, which then only holds the place and cannot be typed in: words as they are spoken. */
  over?: ReactNode;
};

/** Words over the field, with the last ones in view, as in the field under them. */
function Over({ feltRef, children }: { feltRef: FeltRef; children: ReactNode }) {
  const rot = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    for (const el of [rot.current, feltRef.current]) if (el) el.scrollTop = el.scrollHeight;
  });
  return <span ref={rot} className="cw-bar-over" aria-hidden="true">{children}</span>;
}

export function Felt({ feltRef, tekst, onTekst, onTast, tekster, maksTegn, onKlikk, over }: FeltProps) {
  const laast = over !== undefined;
  useFeltHoyde(feltRef, tekst);
  return (
    <span className="cw-bar-field-slot">
      <textarea
        ref={feltRef}
        className="cw-bar-field"
        rows={1}
        maxLength={maksTegn}
        readOnly={laast || undefined}
        value={tekst}
        placeholder={tekster.plassholder}
        aria-label={tekster.plassholder}
        enterKeyHint="send"
        onFocus={(e) => merkBrukt(e.target)}
        onClick={onKlikk}
        onChange={(e) => onTekst(e.target.value)}
        onKeyDown={onTast}
      />
      {/* A textarea cuts its own placeholder without an ellipsis, so the visible one is drawn here. */}
      <span className="cw-bar-placeholder" aria-hidden="true">{tekster.plassholder}</span>
      {laast ? <Over feltRef={feltRef}>{over}</Over> : null}
    </span>
  );
}

type KnappProps = {
  strommer: boolean;
  tom: boolean;
  onSend: () => void;
  onStopp: () => void;
  tekster: FeltTekster;
};

export function SendEllerStopp({ strommer, tom, onSend, onStopp, tekster }: KnappProps) {
  return strommer ? (
    <button type="button" className="cw-bar-send" data-stopp="true" aria-label={tekster.stopp}
      title={tekster.stopp} onClick={onStopp}><StoppIkon /></button>
  ) : (
    <button type="button" className="cw-bar-send" aria-label={tekster.send} title={tekster.send}
      disabled={tom} onClick={onSend}><SendIkon /></button>
  );
}
