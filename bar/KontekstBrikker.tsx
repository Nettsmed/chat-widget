"use client";
// Context chips: the app's list drawn inside the field (each with ✕), what a thread shows a question had, and the key
// hint for the app's own rows. The list and the removal are the app's; the bar never changes either.
import {
  useEffect, useId, useLayoutEffect, useRef, useState,
  type MouseEvent, type PointerEvent, type ReactNode, type RefObject,
} from "react";
import { OppIkon, SmaaLukkIkon } from "./ikoner";
import { BRIKKE_GAP, fyll, nokler, useNyeIder, velgSynlige } from "./kontekst";
import { STANDARD_TEKSTER, type BarTekster } from "./tekster";
import type { KontekstElement } from "./types";

/** Where the focus goes when the chip it was on goes away. */
type Fokusmal = { felt: () => void; komponist: () => void; feltHarFokus: () => boolean };

type Ventende = { nokler: string[]; fjernet: string; peker: string; tid: number };

/** The keys after `i`, then the ones before it, nearest first. */
const naermest = (keys: readonly string[], i: number) => [...keys.slice(i + 1), ...keys.slice(0, i).reverse()];

/** Whether `rad` is wider than the row it stands in, so some chips must fold. Measured with every chip shown. */
function usePlass(rad: RefObject<HTMLUListElement | null>, noekkel: string, antall: number, apen: boolean) {
  const [synlige, settSynlige] = useState(Number.POSITIVE_INFINITY);
  const [bredde, settBredde] = useState(0);
  useLayoutEffect(() => {
    const el = rad.current;
    if (!el) return;
    el.setAttribute("data-maal", "");
    const bredder = [...el.querySelectorAll<HTMLElement>(":scope > .cw-bar-ctx-chip")].map((c) => c.offsetWidth);
    const pluss = el.querySelector<HTMLElement>(".cw-bar-ctx-more")?.offsetWidth ?? 0;
    const ledig = el.clientWidth;
    el.removeAttribute("data-maal");
    settSynlige(velgSynlige(bredder, ledig, pluss, BRIKKE_GAP));
  }, [rad, noekkel, apen, bredde]);
  useEffect(() => {
    const komponist = rad.current?.closest(".cw-bar-composer");
    if (!komponist || typeof ResizeObserver === "undefined") return;
    let sist = komponist.clientWidth;
    const ro = new ResizeObserver(() => {
      if (komponist.clientWidth !== sist) { sist = komponist.clientWidth; settBredde(sist); }
    });
    ro.observe(komponist);
    return () => ro.disconnect();
  }, [rad, antall > 0]);
  return synlige;
}

type BrikkeProps = {
  /** The app's own single chip (`kontekstChip`), before the list. */
  chip: ReactNode;
  liste: readonly KontekstElement[];
  onFjern: ((id: string) => void) | undefined;
  tekster: BarTekster;
  fokus: Fokusmal;
  apen: boolean;
  settApen: (apen: boolean) => void;
};

/** The chips in the field: one per item, ✕ on each, «+N» for what does not fit. */
export function KontekstBrikker({ chip, liste, onFjern, tekster, fokus, apen, settApen }: BrikkeProps) {
  const rad = useRef<HTMLUListElement>(null);
  const radId = useId();
  const keys = nokler(liste);
  const noekkel = liste.map((k, i) => `${keys[i]}\u0002${k.label}`).join("\u0001");
  const ny = useNyeIder(keys);
  const antall = liste.length;
  const synlige = usePlass(rad, noekkel, antall, apen);
  const ventende = useRef<Ventende | null>(null);
  const peker = useRef("");
  const skjulte = apen ? 0 : Math.max(0, antall - synlige);
  const erNyttSkjult = keys.some((k, i) => i >= synlige && !apen && ny.has(k));

  useEffect(() => { if (apen && antall < 2) settApen(false); }, [apen, antall, settApen]);
  // The chip that had the focus is gone: its neighbour takes it. Not when the app kept the chip, or long after.
  useEffect(() => {
    const v = ventende.current;
    if (!v) return;
    if (Date.now() - v.tid > 2000) { ventende.current = null; return; }
    if (keys.includes(v.fjernet)) return;
    ventende.current = null;
    const brikker = [...(rad.current?.querySelectorAll<HTMLElement>(":scope > .cw-bar-ctx-chip:not([hidden])") ?? [])];
    for (const k of v.nokler) {
      const x = brikker.find((b) => b.dataset.nokkel === k)?.querySelector<HTMLElement>(".cw-bar-ctx-x");
      if (x) return x.focus({ preventScroll: true });
    }
    const mer = rad.current?.querySelector<HTMLElement>(".cw-bar-ctx-more");
    if (mer && !mer.closest("[hidden]")) return mer.focus({ preventScroll: true });
    if (v.peker === "touch") fokus.komponist();
    else fokus.felt();
  }, [noekkel]);

  const fjern = (i: number, e: MouseEvent) => {
    const id = liste[i]?.id;
    // The field has the focus (a keyboard is up): it keeps it. Nothing moves to a chip, nothing blurs the field.
    if (fokus.feltHarFokus()) {
      ventende.current = null;
      if (id !== undefined) onFjern?.(id);
      return;
    }
    const keyboard = e.detail === 0 && peker.current === "";
    ventende.current = {
      nokler: naermest(keys, i), fjernet: keys[i] ?? "", peker: keyboard ? "tast" : peker.current, tid: Date.now(),
    };
    peker.current = "";
    if (id !== undefined) onFjern?.(id);
  };
  if (antall === 0) return chip ? <span className="cw-bar-chip-slot">{chip}</span> : null;
  const flere = skjulte > 0 || apen;
  return (
    <span className="cw-bar-chip-slot">
      {chip}
      <ul ref={rad} id={radId} className="cw-bar-ctx" role="list" aria-label={tekster.kontekstTittel}
        data-apen={apen ? "true" : undefined}>
        {liste.map((k, i) => (
          <li key={keys[i]} className="cw-bar-ctx-chip" data-nokkel={keys[i]} title={k.label}
            hidden={!apen && i >= synlige} data-ny={ny.has(keys[i] ?? "") ? "true" : undefined}>
            <span className="cw-bar-ctx-label">{k.label}</span>
            {onFjern ? (
              <button type="button" className="cw-bar-ctx-x"
                aria-label={fyll(tekster.kontekstFjern, { label: k.label })}
                onPointerDown={(e: PointerEvent) => { peker.current = e.pointerType; }}
                onMouseDown={(e) => { if (fokus.feltHarFokus()) e.preventDefault(); }}
                onBlur={() => { peker.current = ""; }} onClick={(e) => fjern(i, e)}>
                <SmaaLukkIkon />
              </button>
            ) : null}
          </li>
        ))}
        <li className="cw-bar-ctx-extra" hidden={!flere}>
          <button type="button" className="cw-bar-ctx-more" aria-expanded={apen} aria-controls={radId}
            aria-label={apen ? tekster.kontekstFaerre : fyll(tekster.kontekstFlere, { n: skjulte })}
            data-ny={erNyttSkjult ? "true" : undefined} onClick={() => settApen(!apen)}>
            {apen ? <OppIkon /> : `+${skjulte || Math.max(1, antall - 1)}`}
          </button>
        </li>
      </ul>
    </span>
  );
}

/** What a thread shows above a question: the chips it was sent with. Plain text, no ✕. */
export function SendteBrikker({ liste, tekster }: { liste: readonly KontekstElement[]; tekster: BarTekster }) {
  const KAP = 6;
  const rest = liste.slice(KAP);
  const keys = nokler(liste);
  return (
    <ul className="cw-bar-sent-ctx" role="list" aria-label={tekster.kontekstTittel}>
      {liste.slice(0, KAP).map((k, i) => (
        <li key={keys[i]} className="cw-bar-sent-chip" title={k.label}>{k.label}</li>
      ))}
      {rest.length > 0 ? (
        <li className="cw-bar-sent-more" title={rest.map((k) => k.label).join(", ")}
          aria-label={rest.map((k) => k.label).join(", ")}>+{rest.length}</li>
      ) : null}
    </ul>
  );
}

/**
 * The key hint for the app's own row, shown by bar.css while the row (marked with `useKontekstRad`) is hovered or has
 * the focus, never on a touch screen. `valgt` adds «fjern». The app binds the key; `tast` is only the text.
 */
export function KontekstTast({ valgt, tast = "⌘E", tekster }: {
  valgt: boolean; tast?: string; tekster?: Partial<BarTekster>;
}) {
  const t = { ...STANDARD_TEKSTER, ...tekster };
  return (
    <span className="cw-bar-rad-tast" aria-hidden="true">
      <kbd className="cw-bar-key">{tast}</kbd>
      {valgt ? <span className="cw-bar-rad-tast-fjern"> {t.kontekstTastFjern}</span> : null}
    </span>
  );
}
