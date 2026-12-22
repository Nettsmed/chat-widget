// The conversation in this tab: it survives a page change and is gone when the tab closes. Pure, and never throws: a
// browser that refuses storage gives a panel that forgets.
import { erAktiv, feilet, type BarTraad, type BarTur } from "../kjerne/traad";

const VERSJON = 1;
const MAKS_TURER = 20;

export type Lagret = { okt: string; traad: BarTraad; apen: boolean };

const erTekst = (x: unknown): x is string => typeof x === "string";
const erTur = (x: unknown): x is BarTur => {
  if (typeof x !== "object" || x === null) return false;
  const t = x as Partial<BarTur>;
  return erTekst(t.id) && erTekst(t.sporsmal) && erTekst(t.tekst) && erTekst(t.tilstand)
    && Array.isArray(t.statuser) && Array.isArray(t.data);
};

/** What was stored under `nokkel`, or null for nothing, something else or an older shape. */
export function lesLagret(nokkel: string, brutt: string): Lagret | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(nokkel) ?? "null") as (Lagret & { v?: unknown }) | null;
    if (!x || x.v !== VERSJON || !erTekst(x.okt) || !erTekst(x.traad?.id)) return null;
    if (!Array.isArray(x.traad.turer) || !x.traad.turer.every(erTur)) return null;
    // An answer that ran when the page went away is not coming: its text stays, and it can be asked again.
    const turer = x.traad.turer.map((t) => (erAktiv(t) ? feilet(t, brutt) : t));
    return { okt: x.okt, traad: { id: x.traad.id, turer }, apen: x.apen === true };
  } catch {
    return null;
  }
}

export function skrivLagret(nokkel: string, l: Lagret): void {
  try {
    const traad = { id: l.traad.id, turer: l.traad.turer.slice(-MAKS_TURER) };
    sessionStorage.setItem(nokkel, JSON.stringify({ v: VERSJON, okt: l.okt, traad, apen: l.apen }));
  } catch {
    // Full or refused: the panel works on, it only forgets.
  }
}

/** An id for the server's log and token caps. It says nothing about the visitor. */
export function nyOkt(): string {
  const tilfeldig = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `p-${tilfeldig}`;
}
