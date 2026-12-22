"use client";
// Context chips: the app's list drawn inside the field (each with ✕), what a thread shows a question had, and the key
// hint for the app's own rows. The list and the removal are the app's; the bar never changes either.
import {
  useEffect, useId, useLayoutEffect, useRef, useState,
  type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject,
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
    // The sheet's layout (a phone on its side, a keyboard) changes the room of the chips without changing the
    // composer's width: measure again when it says so.
    const ark = komponist.closest(".cw-bar-sheet");
    const mo = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => settBredde((b) => b + 1));
    if (ark) mo?.observe(ark, { attributes: true, attributeFilter: ["data-lav", "data-tastatur"] });
    return () => { ro.disconnect(); mo?.disconnect(); };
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

type Kobling = Pick<BrikkeProps, "liste" | "onFjern" | "fokus"> & {
  rad: RefObject<HTMLUListElement | null>;
  keys: readonly string[];
  noekkel: string;
};

/**
 * ✕ and the focus after it. The chip that had the focus is gone: its neighbour takes it, else «+N», else the field
 * (or the composer after a touch, so no keyboard comes up). Not when the app kept the chip, or long after.
 */
function useFjerning({ liste, onFjern, fokus, rad, keys, noekkel }: Kobling) {
  const ventende = useRef<Ventende | null>(null);
  const peker = useRef("");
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
  return { fjern, merkPeker: (type: string) => { peker.current = type; }, slippPeker: () => { peker.current = ""; } };
}

/** A key held down repeats Enter (and Space on some browsers): the first press acts, the repeats do not. */
const ikkeGjenta = (e: KeyboardEvent) => {
  if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
};

/** The field has the focus (a keyboard is up): a press on a chip control must not take it away. */
const behold = (fokus: Fokusmal) => (e: MouseEvent) => { if (fokus.feltHarFokus()) e.preventDefault(); };

type Rad = BrikkeProps & { keys: readonly string[]; synlige: number; ny: ReadonlySet<string> };

/** The `<li>` of every chip, ✕ on each when the app can take an item out. */
function Brikker({ liste, onFjern, tekster, fokus, apen, keys, synlige, ny, fjerning }: Rad & {
  fjerning: ReturnType<typeof useFjerning>;
}) {
  return liste.map((k, i) => (
    <li key={keys[i]} className="cw-bar-ctx-chip" data-nokkel={keys[i]} title={k.label}
      hidden={!apen && i >= synlige} data-ny={ny.has(keys[i] ?? "") ? "true" : undefined}>
      <span className="cw-bar-ctx-label">{k.label}</span>
      {onFjern ? (
        <button type="button" className="cw-bar-ctx-x" aria-label={fyll(tekster.kontekstFjern, { label: k.label })}
          onPointerDown={(e: PointerEvent) => fjerning.merkPeker(e.pointerType)} onMouseDown={behold(fokus)}
          onBlur={fjerning.slippPeker} onClick={(e) => fjerning.fjern(i, e)}>
          <SmaaLukkIkon />
        </button>
      ) : null}
    </li>
  ));
}

/** «+N» folded, or the arrow that closes the opened list. */
function MerKnapp({ radId, skjulte, antall, nytt, tekster, fokus, apen, settApen }: {
  radId: string; skjulte: number; antall: number; nytt: boolean; tekster: BarTekster; fokus: Fokusmal;
  apen: boolean; settApen: (apen: boolean) => void;
}) {
  const n = skjulte || Math.max(1, antall - 1);
  return (
    <button type="button" className="cw-bar-ctx-more" aria-expanded={apen} aria-controls={radId}
      aria-label={apen ? tekster.kontekstFaerre : fyll(tekster.kontekstFlere, { n })}
      data-ny={nytt ? "true" : undefined} onMouseDown={behold(fokus)} onClick={() => settApen(!apen)}>
      {apen ? <OppIkon /> : `+${n}`}
    </button>
  );
}

/** The chips in the field: one per item, ✕ on each, «+N» for what does not fit. */
export function KontekstBrikker(p: BrikkeProps) {
  const { chip, liste, tekster, fokus, apen, settApen } = p;
  const rad = useRef<HTMLUListElement>(null);
  const radId = useId();
  const keys = nokler(liste);
  const noekkel = liste.map((k, i) => `${keys[i]}\u0002${k.label}`).join("\u0001");
  const ny = useNyeIder(keys);
  const antall = liste.length;
  const synlige = usePlass(rad, noekkel, antall, apen);
  const fjerning = useFjerning({ liste, onFjern: p.onFjern, fokus, rad, keys, noekkel });
  useEffect(() => { if (apen && antall < 2) settApen(false); }, [apen, antall, settApen]);
  if (antall === 0) return chip ? <span className="cw-bar-chip-slot">{chip}</span> : null;
  const skjulte = apen ? 0 : Math.max(0, antall - synlige);
  const nytt = keys.some((k, i) => i >= synlige && !apen && ny.has(k));
  return (
    <span className="cw-bar-chip-slot">
      {chip}
      <ul ref={rad} id={radId} className="cw-bar-ctx" role="list" aria-label={tekster.kontekstTittel}
        data-apen={apen ? "true" : undefined} onKeyDown={ikkeGjenta}>
        <Brikker {...p} keys={keys} synlige={synlige} ny={ny} fjerning={fjerning} />
        <li className="cw-bar-ctx-extra" hidden={skjulte === 0 && !apen}>
          <MerKnapp radId={radId} skjulte={skjulte} antall={antall} nytt={nytt} tekster={tekster} fokus={fokus}
            apen={apen} settApen={settApen} />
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
          aria-label={`+${rest.length}: ${rest.map((k) => k.label).join(", ")}`}>+{rest.length}</li>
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
