"use client";
// Context chips: the app's list drawn inside the field (each with ✕), what a thread shows a question had, and the key
// hint for the app's own rows. The list and the removal are the app's; the bar never changes either.
import {
  useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type KeyboardEvent, type MouseEvent, type MutableRefObject, type PointerEvent, type ReactNode, type RefObject,
} from "react";
import { OppIkon, SmaaLukkIkon } from "../klosser/ikoner";
import { BRIKKE_GAP, egenRad, erMac, fyll, nokler, useNyeIder, velgSynlige } from "./kontekst";
import { ikkeGjenta } from "../klosser/tast";
import { STANDARD_TEKSTER, type BarTekster } from "./tekster";
import type { KontekstElement } from "../kjerne/types";

/** Where the focus goes when the chip it was on goes away. */
type Fokusmal = { felt: () => void; komponist: () => void; feltHarFokus: () => boolean };

type Ventende = { nokler: string[]; fjernet: string; peker: string; tid: number };

/** The keys after `i`, then the ones before it, nearest first. */
const naermest = (keys: readonly string[], i: number) => [...keys.slice(i + 1), ...keys.slice(0, i).reverse()];

const RAD_GAP = 6;
/** The box's own padding (2px) on both sides. */
const RAMME = 4;
/** A composer narrower than this (px) gives the chips a row of their own: they and the field would not share one. */
const SMAL_PX = 500;

/** The box has more above or below what it shows: the edge says so (a shadow, drawn by bar.css). */
function merkKant(el: HTMLElement) {
  // Only the opened box scrolls: a folded row has no edge, and a mark there must never take room in it.
  const apen = el.hasAttribute("data-apen");
  const under = apen && el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  const over = apen && el.scrollTop > 1;
  el.toggleAttribute("data-mer-under", under);
  el.toggleAttribute("data-mer-over", over);
}

/**
 * The opened box takes the room the sheet has, in whole rows and at least one: a phone on its side over a keyboard
 * leaves little, and the field under the chips must stay on the screen. The CSS caps the rows; this only lowers it.
 */
function begrensBoks(el: HTMLElement): boolean {
  el.style.removeProperty("max-height");
  const ark = el.closest<HTMLElement>(".cw-bar-sheet");
  if (ark && el.hasAttribute("data-apen")) {
    const rad = el.querySelector<HTMLElement>(".cw-bar-ctx-chip")?.offsetHeight || 30;
    const andre = [...ark.children].reduce(
      (sum, c) => sum + (c.classList.contains("cw-bar-sheet-body") ? 0 : (c as HTMLElement).offsetHeight), 0);
    const rom = ark.clientHeight - (andre - (el.offsetHeight - RAMME));
    const rader = Math.max(1, Math.floor((rom + RAD_GAP) / (rad + RAD_GAP)));
    const hoyde = rader * rad + (rader - 1) * RAD_GAP + RAMME;
    if (hoyde < el.offsetHeight) el.style.maxHeight = `${hoyde}px`;
    merkKant(el);
    // The hint says what Enter will do: it goes before chip rows. One row and the field and still no room for it.
    const hint = ark.querySelector<HTMLElement>(".cw-bar-hint:not([hidden])");
    return hint !== null && rom < rad;
  }
  merkKant(el);
  return false;
}

/** Whether `rad` is wider than the row it stands in, so some chips must fold. Measured with every chip shown. */
function usePlass(
  rad: RefObject<HTMLUListElement | null>, noekkel: string, antall: number, apen: boolean,
  maalt: MutableRefObject<number>, lukk: () => void,
) {
  const [synlige, settSynlige] = useState(Number.POSITIVE_INFINITY);
  const [bredde, settBredde] = useState(0);
  useLayoutEffect(() => {
    const el = rad.current;
    if (!el) return;
    const komp = el.closest(".cw-bar-composer");
    // Not in the sheet: there the chips have a row of their own already, and the lower sheet limits them (data-lav).
    komp?.toggleAttribute("data-smal", komp.clientWidth < SMAL_PX && !komp.closest(".cw-bar-sheet"));
    el.setAttribute("data-maal", "");
    // The folded chips and «+N» carry `hidden`, and an app's CSS reset may make that `display: none !important`
    // (Tailwind's does): they would measure 0 wide and too many chips would be shown. The attribute goes for the
    // measuring and comes back in the same frame.
    const skjult = [...el.querySelectorAll<HTMLElement>("[hidden]")];
    for (const h of skjult) h.hidden = false;
    const bredder = [...el.querySelectorAll<HTMLElement>(":scope > .cw-bar-ctx-chip")].map((c) => c.offsetWidth);
    const pluss = el.querySelector<HTMLElement>(".cw-bar-ctx-more")?.offsetWidth ?? 0;
    const ledig = el.clientWidth;
    for (const h of skjult) h.hidden = true;
    el.removeAttribute("data-maal");
    const trangt = begrensBoks(el);
    maalt.current = velgSynlige(bredder, ledig, pluss, BRIKKE_GAP);
    settSynlige(maalt.current);
    if (trangt) lukk();
  }, [rad, noekkel, apen, bredde]);
  useEffect(() => {
    const komponist = rad.current?.closest(".cw-bar-composer");
    if (!komponist || typeof ResizeObserver === "undefined") return;
    // The foot grows when the hint line comes (a command typed): the room of the opened box changes with it.
    const fot = komponist.closest<HTMLElement>(".cw-bar-sheet-foot");
    let sist = komponist.clientWidth;
    let sistFot = fot?.offsetHeight ?? 0;
    const ro = new ResizeObserver(() => {
      const hoyde = fot?.offsetHeight ?? 0;
      if (komponist.clientWidth === sist && hoyde === sistFot) return;
      sist = komponist.clientWidth;
      sistFot = hoyde;
      settBredde((b) => b + 1);
    });
    ro.observe(komponist);
    if (fot) ro.observe(fot);
    // The sheet's layout (a phone on its side, a keyboard) changes the room of the chips without changing the
    // composer's width: measure again when it says so.
    // Its height (the keyboard) is in its style, which also moves with a scroll: only a changed height counts.
    const ark = komponist.closest<HTMLElement>(".cw-bar-sheet");
    let sistHoyde = ark?.clientHeight ?? 0;
    const mo = typeof MutationObserver === "undefined" ? null : new MutationObserver((poster) => {
      const hoyde = ark?.clientHeight ?? 0;
      if (poster.every((m) => m.attributeName === "style") && hoyde === sistHoyde) return;
      sistHoyde = hoyde;
      settBredde((b) => b + 1);
    });
    if (ark) mo?.observe(ark, { attributes: true, attributeFilter: ["data-lav", "data-tastatur", "style"] });
    const boks = rad.current;
    const rull = () => { if (boks) merkKant(boks); };
    boks?.addEventListener("scroll", rull, { passive: true });
    return () => { ro.disconnect(); mo?.disconnect(); boks?.removeEventListener("scroll", rull); };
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
  // The list (and `rad`) is gone when the last chip is: remember which document or shadow root to ask for the focus.
  const rot = useRef<Document | ShadowRoot | null>(null);
  useEffect(() => {
    const v = ventende.current;
    if (!v) return;
    if (Date.now() - v.tid > 2000) { ventende.current = null; return; }
    if (keys.includes(v.fjernet)) return;
    ventende.current = null;
    // The removed ✕ had the focus, so it is on the body now. Anywhere else the user has gone on: leave it.
    const na = (rot.current ?? document).activeElement;
    if (na && na !== document.body && !na.classList.contains("cw-bar-composer")) return;
    const brikker = [...(rad.current?.querySelectorAll<HTMLElement>(":scope > .cw-bar-ctx-chip:not([hidden])") ?? [])];
    for (const k of v.nokler) {
      const x = brikker.find((b) => b.dataset.nokkel === k)?.querySelector<HTMLElement>(".cw-bar-ctx-x");
      if (x) return x.focus({ preventScroll: true });
    }
    const inne = rad.current?.querySelector<HTMLElement>(".cw-bar-ctx-more");
    const mer = inne && !inne.closest("[hidden]")
      ? inne : rad.current?.parentElement?.querySelector<HTMLElement>(".cw-bar-ctx-close");
    if (mer) return mer.focus({ preventScroll: true });
    if (v.peker === "touch") fokus.komponist();
    else fokus.felt();
  }, [noekkel]);

  const fjern = (i: number, e: MouseEvent) => {
    const id = liste[i]?.id;
    rot.current = e.currentTarget.getRootNode() as Document | ShadowRoot;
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

/** The field has the focus (a keyboard is up): a press on a chip control must not take it away. */
const behold = (fokus: Fokusmal) => (e: MouseEvent) => { if (fokus.feltHarFokus()) e.preventDefault(); };

type Rad = BrikkeProps & { keys: readonly string[]; synlige: number; ny: ReadonlySet<string> };

/** The chip's text: the short one when the app gave it, with the whole name for a screen reader. */
function KortNavn({ k, klasse }: { k: KontekstElement; klasse?: string }) {
  if (!k.kort) return klasse ? <span className={klasse}>{k.label}</span> : k.label;
  return (
    <>
      <span className={klasse} aria-hidden="true">{k.kort}</span>
      <span className="cw-bar-sr">{k.label}</span>
    </>
  );
}

/** The `<li>` of every chip, ✕ on each when the app can take an item out. */
function Brikker({ liste, onFjern, tekster, fokus, apen, keys, synlige, ny, fjerning }: Rad & {
  fjerning: ReturnType<typeof useFjerning>;
}) {
  return liste.map((k, i) => (
    <li key={keys[i]} className="cw-bar-ctx-chip" data-nokkel={keys[i]} title={k.label}
      hidden={!apen && i >= synlige} data-ny={ny.has(keys[i] ?? "") ? "true" : undefined}>
      <KortNavn k={k} klasse="cw-bar-ctx-label" />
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

/** «+N»: opens the list. */
function MerKnapp({ radId, skjulte, nytt, tekster, fokus, bytt }: {
  radId: string; skjulte: number; nytt: boolean; tekster: BarTekster; fokus: Fokusmal;
  bytt: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button type="button" className="cw-bar-ctx-more" aria-expanded="false" aria-controls={radId}
      aria-label={fyll(tekster.kontekstFlere, { n: skjulte })}
      data-ny={nytt ? "true" : undefined} onMouseDown={behold(fokus)} onClick={bytt}>
      +{skjulte}
    </button>
  );
}

/** The arrow that closes the opened list: outside the scrolling box, so it is always in view, and says how many. */
function Sammenfold({ radId, antall, tekster, fokus, bytt }: {
  radId: string; antall: number; tekster: BarTekster; fokus: Fokusmal;
  bytt: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button type="button" className="cw-bar-ctx-close" aria-expanded="true" aria-controls={radId}
      aria-label={fyll(tekster.kontekstFaerre, { n: antall })} onMouseDown={behold(fokus)} onClick={bytt}
      onKeyDown={ikkeGjenta}>
      <OppIkon />
      <span>{antall}</span>
    </button>
  );
}

/** The chips in the field: one per item, ✕ on each, «+N» for what does not fit. */
export function KontekstBrikker(p: BrikkeProps) {
  const { chip, liste, tekster, fokus, apen, settApen } = p;
  const rad = useRef<HTMLUListElement>(null);
  const radId = useId();
  const keys = nokler(liste);
  const noekkel = liste.map((k, i) => `${keys[i]}\u0002${k.label}\u0002${k.kort ?? ""}`).join("\u0001");
  const ny = useNyeIder(keys);
  const antall = liste.length;
  const maalt = useRef(Number.POSITIVE_INFINITY);
  // The list closes itself (few chips left, or no room): the arrow goes, so the focus it had goes on, not to the body.
  const flytt = useRef<"" | "tast" | "peker">("");
  const lukkSelv = () => {
    const k = rad.current?.parentElement?.querySelector(".cw-bar-ctx-close");
    if (k && (k.getRootNode() as Document | ShadowRoot).activeElement === k) flytt.current = "tast";
    settApen(false);
  };
  const synlige = usePlass(rad, noekkel, antall, apen, maalt, lukkSelv);
  // The chip that holds the focus can fold into «+N» when the row is measured again (a long neighbour took the focus
  // after a removal): the focus then goes to «+N», not to the body.
  const holdt = useRef("");
  useLayoutEffect(() => {
    const k = holdt.current;
    const i = keys.indexOf(k);
    if (!k || apen || i < synlige) return;
    const na = ((rad.current?.getRootNode() ?? document) as Document | ShadowRoot).activeElement;
    if (na && na !== document.body && !na.closest("[hidden]")) return;
    holdt.current = "";
    rad.current?.querySelector<HTMLElement>(".cw-bar-ctx-more")?.focus({ preventScroll: true });
  }, [synlige, apen, noekkel]);
  const fjerning = useFjerning({ liste, onFjern: p.onFjern, fokus, rad, keys, noekkel });
  useEffect(() => { if (apen && antall < 2) lukkSelv(); }, [apen, antall]);
  // The focus follows the toggle when the toggle had it: the button that was pressed goes away with the state. Closing
  // waits for the new measure: «+N» is hidden until it says some chips fold; none fold, the focus goes to the field.
  useLayoutEffect(() => {
    if (!flytt.current) return;
    const mal = rad.current?.parentElement?.querySelector<HTMLElement>(apen ? ".cw-bar-ctx-close" : ".cw-bar-ctx-more");
    if (apen || (mal && !mal.closest("[hidden]"))) {
      flytt.current = "";
      mal?.focus({ preventScroll: true });
    } else if (antall - maalt.current <= 0) {
      const peker = flytt.current === "peker";
      flytt.current = "";
      if (peker) fokus.komponist(); else fokus.felt();
    }
  }, [apen, synlige, antall]);
  const bytt = (e: MouseEvent<HTMLButtonElement>) => {
    const rot = e.currentTarget.getRootNode() as Document | ShadowRoot;
    flytt.current = rot.activeElement !== e.currentTarget ? "" : e.detail === 0 ? "tast" : "peker";
    settApen(!apen);
  };
  if (antall === 0) return chip ? <span className="cw-bar-chip-slot">{chip}</span> : null;
  const skjulte = apen ? 0 : Math.max(0, antall - synlige);
  const nytt = keys.some((k, i) => i >= synlige && !apen && ny.has(k));
  return (
    <span className="cw-bar-chip-slot" data-egen-rad={egenRad(liste) ? "true" : undefined}>
      {chip}
      <ul ref={rad} id={radId} className="cw-bar-ctx" role="list" aria-label={tekster.kontekstTittel}
        data-apen={apen ? "true" : undefined} onKeyDown={ikkeGjenta}
        onFocus={(e) => { holdt.current = e.target.closest<HTMLElement>(".cw-bar-ctx-chip")?.dataset.nokkel ?? ""; }}
        onBlur={(e) => { if (e.relatedTarget) holdt.current = ""; }}>
        <Brikker {...p} keys={keys} synlige={synlige} ny={ny} fjerning={fjerning} />
        <li className="cw-bar-ctx-extra" hidden={apen || skjulte === 0}>
          <MerKnapp radId={radId} skjulte={apen ? Math.max(1, antall - 1) : skjulte} nytt={nytt} tekster={tekster}
            fokus={fokus} bytt={bytt} />
        </li>
      </ul>
      {apen ? <Sammenfold radId={radId} antall={antall} tekster={tekster} fokus={fokus} bytt={bytt} /> : null}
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
        <li key={keys[i]} className="cw-bar-sent-chip" title={k.label}><KortNavn k={k} /></li>
      ))}
      {rest.length > 0 ? (
        <li className="cw-bar-sent-more" title={rest.map((k) => k.label).join(", ")}
          aria-label={`+${rest.length}: ${rest.map((k) => k.label).join(", ")}`}>+{rest.length}</li>
      ) : null}
    </ul>
  );
}

const ingenAbonnement = () => () => {};

/**
 * «⌘E» on a Mac, «Ctrl+E» elsewhere (the key `erKontekstTast` takes). The server renders «Ctrl+E»; the client
 * reads the platform when it hydrates, so React finds no mismatch.
 */
export function useKontekstTast() {
  return useSyncExternalStore(ingenAbonnement, () => (erMac() ? "⌘E" : "Ctrl+E"), () => "Ctrl+E");
}

/**
 * The key hint for the app's own row, shown by bar.css while the row (marked with `useKontekstRad`) is hovered or has
 * the focus, never on a touch screen. `valgt` adds «fjern». The app binds the key; `tast` is only the text.
 */
export function KontekstTast({ valgt, tast, tekster }: {
  valgt: boolean; tast?: string; tekster?: Partial<BarTekster>;
}) {
  const t = { ...STANDARD_TEKSTER, ...tekster };
  const plattform = useKontekstTast();
  return (
    <span className="cw-bar-rad-tast" aria-hidden="true">
      <kbd className="cw-bar-key">{tast ?? plattform}</kbd>
      {valgt ? <span className="cw-bar-rad-tast-fjern"> {t.kontekstTastFjern}</span> : null}
    </span>
  );
}
