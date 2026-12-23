// The conversation in this tab: it survives a page change and goes with the tab. Pure, and never throws: a browser that
// refuses storage gives a panel that forgets, and whatever else is found under the key is ignored.
import type { KontekstElement } from "../../kjerne/types";
import { erAktiv, feilet, type BarDataDel, type BarTraad, type BarTur } from "../../kjerne/traad";

const VERSJON = 1;
/** Enough to read back over; more would only fill the tab's storage. */
export const MAKS_TURER = 20;

export type Lagret = { okt: string; traad: BarTraad; apen: boolean; lest: boolean };

const TILSTANDER: readonly unknown[] = ["venter", "strommer", "ferdig", "feil", "stoppet"] satisfies BarTur["tilstand"][];
const erTekst = (x: unknown): x is string => typeof x === "string";
const erObjekt = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const erData = (x: unknown): x is BarDataDel => erObjekt(x) && erTekst(x.navn);
const erKontekst = (x: unknown): x is KontekstElement => erObjekt(x) && erTekst(x.id) && erTekst(x.label);
const liste = (x: unknown): readonly unknown[] => (Array.isArray(x) ? x : []);

/** A turn made anew from what is known of it, or null. Nothing unknown is let through to what draws it. */
function tur(x: unknown): BarTur | null {
  if (!erObjekt(x) || !erTekst(x.id) || !erTekst(x.sporsmal) || !erTekst(x.tekst) || !TILSTANDER.includes(x.tilstand)) return null;
  const kontekst = liste(x.kontekst).filter(erKontekst).map(({ id, label }) => ({ id, label }));
  return {
    id: x.id, sporsmal: x.sporsmal, tekst: x.tekst, tilstand: x.tilstand as BarTur["tilstand"],
    statuser: liste(x.statuser).filter(erTekst), data: liste(x.data).filter(erData),
    ...(kontekst.length ? { kontekst } : {}),
    ...(typeof x.start === "number" ? { start: x.start } : {}),
    ...(erTekst(x.feil) ? { feil: x.feil } : {}), ...(x.kanProvesIgjen === false ? { kanProvesIgjen: false } : {}),
  };
}

/** What was stored under `nokkel`, or null for nothing, something else or an older shape. */
export function lesLagret(nokkel: string, brutt: string): Lagret | null {
  try {
    const x: unknown = JSON.parse(sessionStorage.getItem(nokkel) ?? "null");
    if (!erObjekt(x) || x.v !== VERSJON || !erTekst(x.okt) || !erObjekt(x.traad) || !erTekst(x.traad.id)) return null;
    const turer = liste(x.traad.turer).map(tur);
    if (turer.includes(null)) return null;
    // An answer that ran when the page went away is not coming: its text stays, and it can be asked again.
    const hele = (turer as BarTur[]).map((t) => (erAktiv(t) ? feilet(t, brutt) : t));
    return { okt: x.okt, traad: { id: x.traad.id, turer: hele }, apen: x.apen === true, lest: x.lest !== false };
  } catch {
    return null;
  }
}

/** True when it is kept. */
export function skrivLagret(nokkel: string, l: Lagret): boolean {
  try {
    const traad = { id: l.traad.id, turer: l.traad.turer.slice(-MAKS_TURER) };
    sessionStorage.setItem(nokkel, JSON.stringify({ v: VERSJON, okt: l.okt, traad, apen: l.apen, lest: l.lest }));
    return true;
  } catch {
    // Full or refused: the panel works on, it only forgets.
    return false;
  }
}

/** Something is kept under `nokkel`. A browser that will not say is taken at yes. */
export function erLagret(nokkel: string): boolean {
  try {
    return sessionStorage.getItem(nokkel) !== null;
  } catch {
    return true;
  }
}

export function glemLagret(nokkel: string): void {
  try {
    sessionStorage.removeItem(nokkel);
  } catch {
    // Refused: then nothing was kept either.
  }
}

/** An id for the server's log and token caps. It says nothing about the visitor. */
export function nyOkt(): string {
  const tilfeldig = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `p-${tilfeldig}`;
}
