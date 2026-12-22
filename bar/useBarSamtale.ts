// The threads and the streams behind them: sends, stops and retries turns. The thread may be controlled by the app.
// One answer can run per conversation (`BarTraad.id`); showing another conversation never stops it.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { medJobb, uten, type BarJobb } from "./jobber";
import { erAbortError, lagAvbrudd, lesStrom, type AvbruddArsak } from "./kjor";
import {
  erAktiv, medTur, nyTur, ryddTraad, stoppet, TOM_TRAAD, type BarTraad, type BarTur,
} from "./traad";
import type { Samtale } from "./samtaler";
import type { KontekstElement, Send } from "./types";

type Valg<K> = {
  send: Send<K>;
  kontekst: K;
  /** Controlled thread. With it, every change goes through `onTraadEndret` and the app owns storage. */
  traad?: BarTraad | undefined;
  onTraadEndret?: ((traad: BarTraad) => void) | undefined;
  /** The app gives context chips: `send` then always gets `kontekstListe`, also for a question that had none. */
  kontekstGitt?: boolean;
  /** The text for a stream that ended or threw without an end event. */
  feilUtenSlutt: string;
};

export type BarSamtale = {
  traad: BarTraad;
  /** True while a stream runs in the thread shown. */
  strommer: boolean;
  /** Answers running, and answers that ended and are not seen yet, newest last. */
  jobber: readonly BarJobb[];
  /** Forget the ended answer of one conversation: the user has it in front of them. */
  sett: (samtaleId: string | undefined) => void;
  /** `kontekst`: the chips the question goes out with. The turn keeps them, and a retry sends the same. */
  /** True when the question was taken; false while an answer runs (nothing is sent; the field keeps its text). */
  sporr: (tekst: string, nestenKommando?: boolean, kontekst?: readonly KontekstElement[]) => boolean;
  /** Stops the answer of `samtaleId`, or of the conversation shown. An ended one leaves the capsule. */
  stopp: (samtaleId?: string) => void;
  provIgjen: (turId: string) => void;
  /** With a conversation store: shows another conversation (the capsule of one that is not shown). */
  velg?: (samtaleId: string) => void;
  /** With a conversation store: every conversation, for the status pills. */
  samtaler?: readonly Samtale[];
};

let teller = 0;
const nyId = () => `tur-${Date.now().toString(36)}-${(teller++).toString(36)}`;

type SamtaleId = string | undefined;
/** A running answer, and its conversation as it stands now. */
type Aktiv = { turId: string; ctrl: AbortController; traad: BarTraad };
type Aktive = Map<SamtaleId, Aktiv>;
type Endring = (t: BarTraad) => BarTraad;

/**
 * An older copy of the thread, handed back after a stream ended, shows that turn as still running. The turn is
 * finished here: it keeps what the bar has, so `ryddTraad` does not turn it into «Stoppet».
 */
function beholdFerdige(kilde: BarTraad, naa: BarTraad, aktivId: string | undefined): BarTraad {
  if (naa.id !== kilde.id) return kilde;
  const ferdige = new Map(naa.turer.filter((t) => !erAktiv(t)).map((t) => [t.id, t]));
  const eldre = kilde.turer.some((t) => erAktiv(t) && t.id !== aktivId && ferdige.has(t.id));
  if (!eldre) return kilde;
  return { ...kilde, turer: kilde.turer.map((t) => (erAktiv(t) && t.id !== aktivId ? (ferdige.get(t.id) ?? t) : t)) };
}

/**
 * Thread state that is the app's when `traad` is given, else the hook's own. Reads are always current. A change to a
 * conversation that is not shown goes to its running answer's copy and to the app.
 */
function useTraadTilstand(
  traad: BarTraad | undefined, onEndret: ((t: BarTraad) => void) | undefined, aktive: RefObject<Aktive>,
) {
  const [egen, settEgen] = useState<BarTraad>(TOM_TRAAD);
  const styrt = traad !== undefined;
  const kilde = traad ?? egen;
  const naa = useRef<BarTraad>(kilde);
  const sistKilde = useRef<BarTraad | null>(null);
  const meld = useRef(false);
  // Take the source only when it changes: a render between an update and the app storing it keeps the newer thread.
  if (kilde !== sistKilde.current) {
    const aktiv = aktive.current.get(kilde.id);
    const byttet = sistKilde.current !== null && sistKilde.current.id !== kilde.id;
    sistKilde.current = kilde;
    // Back to a conversation whose answer runs: its live copy is at least as new as the app's.
    naa.current = byttet && aktiv ? aktiv.traad
      : ryddTraad(byttet ? kilde : beholdFerdige(kilde, naa.current, aktiv?.turId), aktiv?.turId);
    if (aktiv && !byttet) aktiv.traad = naa.current;
    meld.current = !(byttet && aktiv) && naa.current !== kilde;
  }
  const endreRef = useRef(onEndret);
  endreRef.current = onEndret;
  const oppdater = useCallback((id: SamtaleId, f: Endring) => {
    const aktiv = aktive.current.get(id);
    const vist = naa.current.id === id;
    const forrige = vist ? naa.current : aktiv?.traad;
    if (!forrige) return;
    const neste = f(forrige);
    if (vist) naa.current = neste;
    if (aktiv) aktiv.traad = neste;
    if (styrt) endreRef.current?.(neste);
    else settEgen(neste);
  }, [aktive, styrt]);
  // A settled thread is reported after render. The app's copy then has no stale turns, so it does not loop.
  useEffect(() => {
    if (!meld.current) return;
    meld.current = false;
    if (styrt) endreRef.current?.(naa.current);
    else settEgen(naa.current);
  });
  return { traad: naa.current, naa, oppdater };
}

type Tilstand = ReturnType<typeof useTraadTilstand>;

/** The jobs as state: started, ended with what the turn became, and seen. */
function useJobber() {
  const [jobber, settJobber] = useState<readonly BarJobb[]>([]);
  const start = useCallback((samtaleId: SamtaleId, turId: string, sporsmal: string) => {
    settJobber((js) => medJobb(js, { samtaleId, turId, sporsmal, start: Date.now(), tilstand: "jobber" }));
  }, []);
  /** Only an answer that ended by itself is news; a stopped one is not. */
  const slutt = useCallback((samtaleId: SamtaleId, turId: string, tur: BarTur | undefined) => {
    const tilstand = tur?.tilstand;
    settJobber((js) => (tilstand === "ferdig" || tilstand === "feil"
      ? js.map((j) => (j.samtaleId === samtaleId && j.turId === turId ? { ...j, tilstand } : j))
      : uten(js, (j) => j.samtaleId === samtaleId && j.turId === turId)));
  }, []);
  const sett = useCallback((samtaleId: SamtaleId) => {
    settJobber((js) => uten(js, (j) => j.samtaleId === samtaleId && j.tilstand !== "jobber"));
  }, []);
  return { jobber, start, slutt, sett };
}

/** Starts and stops answers. One runs per conversation. */
function useKjoring<K>(
  valg: Valg<K>, aktive: RefObject<Aktive>, { naa, oppdater }: Pick<Tilstand, "naa" | "oppdater">,
  { start, slutt, sett }: Pick<ReturnType<typeof useJobber>, "start" | "slutt" | "sett">,
) {
  const siste = useRef(valg);
  siste.current = valg;

  const kjor = useCallback(async (turId: string, tekst: string, kontekstListe?: readonly KontekstElement[]) => {
    const ctrl = new AbortController();
    const id = naa.current.id;
    const aktiv: Aktiv = { turId, ctrl, traad: naa.current };
    aktive.current.set(id, aktiv);
    start(id, turId, tekst);
    try {
      await lesStrom({
        ...siste.current, turId, tekst, kontekstListe, signal: ctrl.signal, naa: naa.current,
        // Once stopped, the run has nothing more to say: the app may have deleted the conversation.
        oppdater: (f) => { if (aktive.current.get(id) === aktiv) oppdater(id, f); },
      });
    } finally {
      if (aktive.current.get(id) === aktiv) {
        aktive.current.delete(id);
        slutt(id, turId, aktiv.traad.turer.find((t) => t.id === turId));
      }
    }
  }, [aktive, naa, oppdater, slutt, start]);

  /** Exactly this conversation: a thread without an id has the key `undefined`. */
  const stoppI = useCallback((id: SamtaleId, arsak: AvbruddArsak = "stopp") => {
    const a = aktive.current.get(id);
    if (!a) return sett(id);
    a.ctrl.abort(lagAvbrudd(arsak));
    // Before the run is forgotten: a conversation that is not shown has its thread only there.
    oppdater(id, (t) => medTur(t, a.turId, stoppet));
    aktive.current.delete(id);
    slutt(id, a.turId, undefined);
  }, [aktive, oppdater, sett, slutt]);
  return { kjor, stoppI };
}

export function useBarSamtale<K>(valg: Valg<K>): BarSamtale {
  const aktive = useRef<Aktive>(new Map());
  const { traad, naa, oppdater } = useTraadTilstand(valg.traad, valg.onTraadEndret, aktive);
  const { jobber, start, slutt, sett } = useJobber();
  const { kjor, stoppI } = useKjoring(valg, aktive, { naa, oppdater }, { start, slutt, sett });

  const sporr = useCallback((tekst: string, nestenKommando = false, kontekst?: readonly KontekstElement[]) => {
    const id = naa.current.id;
    if (aktive.current.has(id)) return false;
    const tur = nyTur(nyId(), tekst, nestenKommando, kontekst);
    oppdater(id, (t) => ({ ...t, turer: [...t.turer, tur] }));
    void kjor(tur.id, tekst, kontekst);
    return true;
  }, [kjor, naa, oppdater]);

  const provIgjen = useCallback((turId: string) => {
    const id = naa.current.id;
    const gammel = naa.current.turer.find((t) => t.id === turId);
    if (!gammel || aktive.current.has(id)) return;
    // The last turn answers in place. An older one asks again at the end, with the whole history, and stays as it was.
    const siste = naa.current.turer.at(-1)?.id === turId;
    const nyttId = siste ? turId : nyId();
    const tur = nyTur(nyttId, gammel.sporsmal, gammel.nestenKommando ?? false, gammel.kontekst);
    oppdater(id, (t) => (siste ? medTur(t, turId, () => tur) : { ...t, turer: [...t.turer, tur] }));
    void kjor(nyttId, gammel.sporsmal, gammel.kontekst ?? (valg.kontekstGitt ? [] : undefined));
  }, [kjor, naa, oppdater, valg.kontekstGitt]);

  const stopp = useCallback((samtaleId?: string) => stoppI(samtaleId ?? naa.current.id), [naa, stoppI]);
  const stoppNaa = useRef(stoppI);
  stoppNaa.current = stoppI;
  useEffect(() => {
    const kart = aktive.current;
    return () => {
      // Through the bar's own state too: React can hide the bar and show it again with that state (Activity).
      for (const id of [...kart.keys()]) stoppNaa.current(id, "avmontert");
    };
  }, []);

  const strommer = jobber.some((j) => j.samtaleId === traad.id && j.tilstand === "jobber");
  return { traad, strommer, jobber, sett, sporr, stopp, provIgjen };
}
