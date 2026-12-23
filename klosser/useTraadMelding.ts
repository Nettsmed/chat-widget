"use client";
// What a screen reader hears of the thread: a status while the answer runs, and the finished answer once. The thread
// itself is not live, since every chunk would then be read again.
import { useEffect, useRef, useState } from "react";
import { opplest } from "../kjerne/opplest";
import { erAktiv, type BarTraad, type BarTur } from "../kjerne/traad";
import type { TraadTekster } from "./tekster";

type Tekster = Pick<TraadTekster, "tenker" | "stoppet">;

export type TraadMelding = { tekst: string; nr: number };

/** The turn's phase as a key: a new key is a new message, also when its text is the same as the last one's. */
function fase(tur: BarTur): string {
  return erAktiv(tur) ? `kjorer:${tur.statuser.length}` : tur.tilstand;
}

/** What is said for the turn in that phase. A failed turn has its own `role="alert"`, so nothing is said here. */
function tekstFor(tur: BarTur, tekster: Tekster): string {
  if (erAktiv(tur)) return tur.statuser.at(-1) ?? tekster.tenker;
  if (tur.tilstand === "ferdig") return opplest(tur.tekst);
  return tur.tilstand === "stoppet" ? tekster.stoppet : "";
}

/**
 * The message about the newest turn of the thread shown. Silent on the first render and when another conversation
 * is shown: only what happens in front of the user is spoken. `aktiv` false: the thread is not on screen.
 */
export function useTraadMelding(traad: BarTraad, tekster: Tekster, aktiv = true): TraadMelding {
  const [melding, settMelding] = useState<TraadMelding>({ tekst: "", nr: 0 });
  const sist = useRef<string | null>(null);
  const tur = traad.turer.at(-1);
  const nokkel = tur ? `${traad.id ?? ""}\u0001${tur.id}\u0001${fase(tur)}` : `${traad.id ?? ""}\u0001`;
  const sagt = tur ? tekstFor(tur, tekster) : "";
  const tekstNaa = useRef(sagt);
  tekstNaa.current = sagt;
  useEffect(() => {
    // What was said of another conversation, or before the thread was hidden, is no longer true.
    const tom = () => settMelding((m) => (m.tekst ? { tekst: "", nr: m.nr + 1 } : m));
    // The thread is hidden (the answer works in the background): nothing is said, and showing it again is silent too.
    if (!aktiv) { sist.current = null; tom(); return; }
    const forrige = sist.current;
    sist.current = nokkel;
    if (forrige === null) return;
    if (forrige.split("\u0001")[0] !== nokkel.split("\u0001")[0]) { tom(); return; }
    if (forrige === nokkel) return;
    settMelding((m) => ({ tekst: tekstNaa.current, nr: m.nr + 1 }));
  }, [nokkel, aktiv]);
  return melding;
}
