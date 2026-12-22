// Running one answer: `send`'s events folded into a turn, and why a stream was aborted. Pure, no React.
import { avgrensStrom, erSlutt } from "./strom";
import { feilet, medHendelse, medTur, stoppet, tilHistorikk, type BarTraad, type BarTur } from "./traad";
import type { KontekstElement, Send } from "./types";

/** An error named `AbortError` (what `fetch` throws on abort) is a quiet stop. */
export const erAbortError = (e: unknown) =>
  typeof e === "object" && e !== null && (e as { name?: unknown }).name === "AbortError";

/** Why a stream was aborted: the user pressed Stopp, or the bar (or the store) was torn down. Hiding aborts nothing. */
export type AvbruddArsak = "stopp" | "avmontert";

/** The `signal.reason` the bar aborts with: an `AbortError`, so `fetch` rejects with it and the stream ends quiet. */
export function lagAvbrudd(arsak: AvbruddArsak): Error {
  const e = new Error(arsak);
  e.name = "AbortError";
  (e as Error & { arsak?: AvbruddArsak }).arsak = arsak;
  return e;
}

/** `"stopp"` or `"avmontert"` once the bar aborted `signal`; `undefined` before, or for another abort. */
export function avbruddArsak(signal: AbortSignal): AvbruddArsak | undefined {
  if (!signal.aborted) return undefined;
  const arsak = (signal.reason as { arsak?: unknown } | null)?.arsak;
  return arsak === "stopp" || arsak === "avmontert" ? arsak : undefined;
}

/** Which question this is for, handed to `send` when the bar runs on a store. */
export type Utsendingsid = { samtaleId: string; turId: string; jobbId: string };

type Lesing<K> = {
  send: Send<K>;
  kontekst: K;
  feilUtenSlutt: string;
  turId: string;
  tekst: string;
  kontekstListe: readonly KontekstElement[] | undefined;
  signal: AbortSignal;
  naa: BarTraad;
  oppdater: (f: (t: BarTraad) => BarTraad) => void;
  ids?: Utsendingsid | undefined;
  /** A stream that ends or throws without an end event leaves the turn running (the app polls), not failed. */
  beholdVedBrudd?: boolean | undefined;
};

/**
 * Runs `send` for one turn and folds its events into the thread. Never throws; abort is a quiet stop. True when the
 * connection was lost with `beholdVedBrudd`: the turn is still running, with no stream behind it.
 */
export async function lesStrom<K>(l: Lesing<K>): Promise<boolean> {
  const { send, kontekst, feilUtenSlutt, turId, tekst, kontekstListe, signal, naa, oppdater } = l;
  const endre = (f: (t: BarTur) => BarTur) => oppdater((t) => medTur(t, turId, f));
  let slutt = false;
  try {
    const historikk = tilHistorikk(naa, turId);
    const melding = { tekst, historikk, ...(kontekstListe ? { kontekstListe } : {}), ...(l.ids ?? {}) };
    for await (const h of avgrensStrom(send(melding, kontekst, signal))) {
      if (signal.aborted) break;
      endre((t) => medHendelse(t, h));
      slutt = erSlutt(h);
    }
    if (slutt || signal.aborted) return false;
    if (l.beholdVedBrudd) return true;
    endre((t) => feilet(t, feilUtenSlutt));
  } catch (e) {
    // The thrown message never reaches the user: it can carry provider or internal detail.
    // An `AbortError` the bar did not cause (a fetch that was cut) is a lost stream when the app polls for the answer.
    if (signal.aborted) endre(stoppet);
    else if (l.beholdVedBrudd) return true;
    else if (erAbortError(e)) endre(stoppet);
    else endre((t) => feilet(t, feilUtenSlutt));
  }
  return false;
}
