// The thread and the stream behind it: sends, stops and retries turns. The thread may be controlled by the app.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { avgrensStrom, erSlutt } from "./strom";
import {
  erAktiv, feilet, medHendelse, medTur, nyTur, stoppet, tilHistorikk, TOM_TRAAD, type BarTraad, type BarTur,
} from "./traad";
import type { Send } from "./types";

type Valg<K> = {
  send: Send<K>;
  kontekst: K;
  /** Controlled thread. With it, every change goes through `onTraadEndret` and the app owns storage. */
  traad?: BarTraad | undefined;
  onTraadEndret?: ((traad: BarTraad) => void) | undefined;
  /** The text for a stream that ended or threw without an end event. */
  feilUtenSlutt: string;
};

export type BarSamtale = {
  traad: BarTraad;
  /** True while a stream runs. */
  strommer: boolean;
  sporr: (tekst: string, nestenKommando?: boolean) => void;
  stopp: () => void;
  provIgjen: (turId: string) => void;
};

let teller = 0;
const nyId = () => `tur-${Date.now().toString(36)}-${(teller++).toString(36)}`;

/** An error named `AbortError` (what `fetch` throws on abort) is a quiet stop. */
export const erAbortError = (e: unknown) =>
  typeof e === "object" && e !== null && (e as { name?: unknown }).name === "AbortError";

type Aktiv = { turId: string; ctrl: AbortController };

/**
 * A thread taken from outside (a stored one after reload) can hold turns left in `venter` or `strommer` with no
 * stream behind them. Those become `stoppet`; the turn that is streaming now (`aktivId`) is left alone.
 */
function settStaende(traad: BarTraad, aktivId: string | undefined): BarTraad {
  const staende = traad.turer.some((t) => erAktiv(t) && t.id !== aktivId);
  return staende ? { ...traad, turer: traad.turer.map((t) => (t.id === aktivId ? t : stoppet(t))) } : traad;
}

/** Thread state that is the app's when `traad` is given, else the hook's own. Reads are always current. */
function useTraadTilstand(
  traad: BarTraad | undefined, onEndret: ((t: BarTraad) => void) | undefined, aktiv: RefObject<Aktiv | null>,
) {
  const [egen, settEgen] = useState<BarTraad>(TOM_TRAAD);
  const styrt = traad !== undefined;
  const kilde = traad ?? egen;
  const naa = useRef<BarTraad>(kilde);
  const sistKilde = useRef<BarTraad | null>(null);
  const meld = useRef(false);
  // Take the source only when it changes: a render between an update and the app storing it keeps the newer thread.
  if (kilde !== sistKilde.current) {
    sistKilde.current = kilde;
    naa.current = settStaende(kilde, aktiv.current?.turId);
    meld.current = naa.current !== kilde;
  }
  const endreRef = useRef(onEndret);
  endreRef.current = onEndret;
  const oppdater = useCallback((f: (t: BarTraad) => BarTraad) => {
    const neste = f(naa.current);
    naa.current = neste;
    if (styrt) endreRef.current?.(neste);
    else settEgen(neste);
  }, [styrt]);
  // A settled thread is reported after render. The app's copy then has no stale turns, so it does not loop.
  useEffect(() => {
    if (!meld.current) return;
    meld.current = false;
    if (styrt) endreRef.current?.(naa.current);
    else settEgen(naa.current);
  });
  return { traad: naa.current, naa, oppdater };
}

type Lesing<K> = Valg<K> & {
  turId: string;
  tekst: string;
  signal: AbortSignal;
  naa: BarTraad;
  oppdater: (f: (t: BarTraad) => BarTraad) => void;
};

/** Runs `send` for one turn and folds its events into the thread. Never throws; abort is a quiet stop. */
async function lesStrom<K>({ send, kontekst, feilUtenSlutt, turId, tekst, signal, naa, oppdater }: Lesing<K>) {
  const endre = (f: (t: BarTur) => BarTur) => oppdater((t) => medTur(t, turId, f));
  let slutt = false;
  try {
    const historikk = tilHistorikk(naa, turId);
    for await (const h of avgrensStrom(send({ tekst, historikk }, kontekst, signal))) {
      if (signal.aborted) break;
      endre((t) => medHendelse(t, h));
      slutt = erSlutt(h);
    }
    if (!slutt && !signal.aborted) endre((t) => feilet(t, feilUtenSlutt));
  } catch (e) {
    // The thrown message never reaches the user: it can carry provider or internal detail.
    if (signal.aborted || erAbortError(e)) endre(stoppet);
    else endre((t) => feilet(t, feilUtenSlutt));
  }
}

export function useBarSamtale<K>(valg: Valg<K>): BarSamtale {
  const aktiv = useRef<Aktiv | null>(null);
  const { traad, naa, oppdater } = useTraadTilstand(valg.traad, valg.onTraadEndret, aktiv);
  const [strommer, settStrommer] = useState(false);
  const siste = useRef(valg);
  siste.current = valg;

  const kjor = useCallback(async (turId: string, tekst: string) => {
    const ctrl = new AbortController();
    aktiv.current = { turId, ctrl };
    settStrommer(true);
    try {
      await lesStrom({ ...siste.current, turId, tekst, signal: ctrl.signal, naa: naa.current, oppdater });
    } finally {
      if (aktiv.current?.ctrl === ctrl) {
        aktiv.current = null;
        settStrommer(false);
      }
    }
  }, [naa, oppdater]);

  const stopp = useCallback(() => {
    const a = aktiv.current;
    if (!a) return;
    a.ctrl.abort();
    aktiv.current = null;
    settStrommer(false);
    oppdater((t) => medTur(t, a.turId, stoppet));
  }, [oppdater]);

  const sporr = useCallback((tekst: string, nestenKommando = false) => {
    if (aktiv.current) return;
    const tur = nyTur(nyId(), tekst, nestenKommando);
    oppdater((t) => ({ ...t, turer: [...t.turer, tur] }));
    void kjor(tur.id, tekst);
  }, [kjor, oppdater]);

  const provIgjen = useCallback((turId: string) => {
    const gammel = naa.current.turer.find((t) => t.id === turId);
    if (!gammel || aktiv.current) return;
    const tur = nyTur(turId, gammel.sporsmal, gammel.nestenKommando ?? false);
    oppdater((t) => medTur(t, turId, () => tur));
    void kjor(turId, gammel.sporsmal);
  }, [kjor, naa, oppdater]);

  useEffect(() => () => aktiv.current?.ctrl.abort(), []);

  return { traad, strommer, sporr, stopp, provIgjen };
}
