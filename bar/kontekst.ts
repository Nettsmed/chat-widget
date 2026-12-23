"use client";
// Context chips as data and hooks: which chips fit a row, which are new, what a screen reader is told, and the marks
// the app puts on its own rows. No JSX here; the drawing is in KontekstBrikker.tsx.
import { useCallback, useEffect, useRef, useState } from "react";
import type { BarTekster } from "./tekster";
import type { KontekstElement } from "../kjerne/types";

/** How long a new chip, and the row it came from, shows its mark (ms). */
export const BLINK_MS = 1200;

/** The gap between chips (px), as `.cw-bar-ctx` has it in bar.css. */
export const BRIKKE_GAP = 6;

/** A copy of the chips as the bar stores and sends them: only the contract's own fields, so the app's later edits stay out. */
export const kopierKontekst = (liste: readonly KontekstElement[]): KontekstElement[] =>
  liste.map(({ id, label, kort }) => (kort ? { id, label, kort } : { id, label }));

/** Two or more chips with a short text have a row of their own above the field, so what is written keeps its width. */
export const egenRad = (liste: readonly KontekstElement[]): boolean => liste.length > 1 && liste.some((k) => k.kort);

/** `{label}` and `{n}` in a text. */
export const fyll = (mal: string, verdier: { label?: string; n?: number }) =>
  mal.replace(/\{(label|n)\}/g, (_, nokkel: string) => (
    nokkel === "label" ? verdier.label ?? "" : String(verdier.n ?? "")
  ));

/**
 * How many chips of `bredder` (px, in order) fit a row of `ledig` px, with room for the «+N» button (`pluss`) when
 * some are folded. The first chip always shows: it shrinks to what is left. No layout (`ledig` 0): all of them.
 */
export function velgSynlige(bredder: readonly number[], ledig: number, pluss: number, gap: number): number {
  const n = bredder.length;
  if (n === 0 || ledig <= 0) return n;
  const sum = (k: number) => bredder.slice(0, k).reduce((a, b) => a + b, 0) + gap * Math.max(0, k - 1);
  if (sum(n) <= ledig) return n;
  for (let k = n - 1; k >= 1; k--) if (sum(k) + gap + pluss <= ledig) return k;
  return 1;
}

/** A key for a list that may repeat an id: the id, and which time it came. */
export function nokler(liste: readonly { id: string }[]): string[] {
  const sett = new Map<string, number>();
  return liste.map(({ id }) => {
    const n = sett.get(id) ?? 0;
    sett.set(id, n + 1);
    return n === 0 ? id : `${id}\u0000${n}`;
  });
}

const INGEN: ReadonlySet<string> = new Set();

/** The ids that came into `liste` since the last render, for `BLINK_MS`. The first render has none. */
export function useNyeIder(ider: readonly string[]): ReadonlySet<string> {
  const [ny, settNy] = useState<ReadonlySet<string>>(INGEN);
  const forrige = useRef<ReadonlySet<string> | null>(null);
  const tidtakere = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const noekkel = ider.join("\u0001");
  useEffect(() => {
    const naa = new Set(ider);
    const for_ = forrige.current;
    forrige.current = naa;
    if (!for_) return;
    const borte = [...for_].filter((id) => !naa.has(id));
    for (const id of borte) { clearTimeout(tidtakere.current.get(id)); tidtakere.current.delete(id); }
    if (borte.length) settNy((s) => new Set([...s].filter((x) => !borte.includes(x))));
    const lagt = ider.filter((id) => !for_.has(id));
    if (lagt.length === 0) return;
    settNy((s) => new Set([...s, ...lagt]));
    for (const id of lagt) {
      clearTimeout(tidtakere.current.get(id));
      tidtakere.current.set(id, setTimeout(() => {
        tidtakere.current.delete(id);
        settNy((s) => new Set([...s].filter((x) => x !== id)));
      }, BLINK_MS));
    }
  }, [noekkel]);
  useEffect(() => {
    const t = tidtakere.current;
    return () => { for (const h of t.values()) clearTimeout(h); };
  }, []);
  return ny;
}

/** What a screen reader hears when the list changes. Empty on the first render and when nothing changed. */
export function useKontekstMelding(
  liste: readonly KontekstElement[], tekster: BarTekster,
): { tekst: string; nr: number } {
  const [melding, settMelding] = useState({ tekst: "", nr: 0 });
  const forrige = useRef<readonly KontekstElement[] | null>(null);
  const noekkel = liste.map((k) => `${k.id}\u0002${k.label}`).join("\u0001");
  useEffect(() => {
    const for_ = forrige.current;
    forrige.current = liste;
    if (!for_) return;
    const fantes = new Set(for_.map((k) => k.id));
    const finnes = new Set(liste.map((k) => k.id));
    const lagt = liste.filter((k) => !fantes.has(k.id));
    const borte = for_.filter((k) => !finnes.has(k.id));
    const tekst = [
      lagt.length === 1 ? fyll(tekster.kontekstLagtTil, { label: lagt[0]?.label ?? "" })
        : lagt.length > 1 ? fyll(tekster.kontekstFlereLagtTil, { n: lagt.length }) : "",
      borte.length === 1 ? fyll(tekster.kontekstFjernet, { label: borte[0]?.label ?? "" })
        : borte.length > 1 ? fyll(tekster.kontekstFlereFjernet, { n: borte.length }) : "",
    ].filter(Boolean).join(". ");
    // `nr` makes the same text a new message: the status node is replaced, and a screen reader says it again.
    if (tekst) settMelding((m) => ({ tekst, nr: m.nr + 1 }));
  }, [noekkel]);
  return melding;
}

/** The marks an app puts on one of its own rows. */
export type RadMerke = {
  "data-cw-rad": "";
  /** `"true"` while the row is one of the chips. */
  "data-valgt"?: "true";
  /** Present for a moment after the row became a chip. */
  "data-blink"?: "";
};

/**
 * For the app's own rows: `const rad = useKontekstRad(liste)`, then `{...rad(id)}` on the row's element. The row gets
 * `data-cw-rad` (the stylesheet shows its `KontekstTast` on hover and focus), `data-valgt` while it is a chip, and
 * `data-blink` for a moment after it became one. The mark is drawn by bar.css; the app adds no CSS.
 */
export function useKontekstRad(liste: readonly { id: string }[]): (id: string) => RadMerke {
  const ider = liste.map((k) => k.id);
  const ny = useNyeIder(ider);
  const valgte = new Set(ider);
  return useCallback((id: string): RadMerke => ({
    "data-cw-rad": "",
    ...(valgte.has(id) ? { "data-valgt": "true" as const } : {}),
    ...(ny.has(id) && valgte.has(id) ? { "data-blink": "" as const } : {}),
  }), [ider.join("\u0001"), ny]);
}

/** The key's shape this needs: a `KeyboardEvent`, or an object with these fields. */
export type TastHendelse = Pick<
  KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "repeat" | "isComposing"
> & { target: EventTarget | null; composedPath?: () => EventTarget[] };

/** Whether the platform is a Mac, iPhone or iPad: there ⌘ is the key, and Ctrl+E is «end of line». */
export function erMac(): boolean {
  if (typeof navigator === "undefined") return false;
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac|iphone|ipad/i.test(n.userAgentData?.platform ?? n.platform ?? "");
}

/** Input types that take no text. */
const KNAPPETYPER: ReadonlySet<string> = new Set(["checkbox", "radio", "range", "button", "submit", "reset", "image"]);

/** A field that takes text, other than the bar's own: the key belongs to it. */
function annetTekstfelt(mal: EventTarget | null | undefined): boolean {
  if (typeof Element === "undefined" || !(mal instanceof Element)) return false;
  if (mal.matches("textarea.cw-bar-field")) return false;
  // A tick, a choice, a slider and a button take no text: ⌘E still works after one of them has the focus.
  if (mal instanceof HTMLInputElement && KNAPPETYPER.has(mal.type)) return false;
  if (mal.matches("button")) return false;
  return mal.matches("input, textarea, select") || (mal as HTMLElement).isContentEditable
    || mal.closest("[contenteditable]:not([contenteditable='false'])") !== null;
}

/**
 * Whether `e` is the key an app binds to add or remove the row under the pointer (or in focus): ⌘E on a Mac,
 * Ctrl+E elsewhere (`mac` says which; default from the platform). Not a repeat, not during a composition, no other
 * modifier, and not while another text field, a contenteditable or a rename has the focus. The bar's own field is the
 * exception: the focus goes there after the first press, and the next row must still be addable.
 */
export function erKontekstTast(e: TastHendelse, mac: boolean = erMac(), tast = "e"): boolean {
  if (typeof e.key !== "string" || e.key.toLowerCase() !== tast) return false;
  if (e.repeat || e.isComposing || e.altKey || e.shiftKey) return false;
  if (mac ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey) return false;
  // Inside a shadow root `target` is the host; the path starts at the element that really has the focus.
  return !annetTekstfelt(e.composedPath?.()[0] ?? e.target);
}
