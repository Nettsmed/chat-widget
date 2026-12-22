"use client";
// The bar's conversation state when it runs on a store (docs/bar-contract.md § Background conversations): the same
// shape as `useBarSamtale`, read from the store, so nothing the bar draws depends on which of the two it is.
import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import type { BarJobb } from "../kjerne/jobber";
import type { BarSamtale } from "./samtale";
import { erOpptatt, type Samtale, type SamtaleLager, type SamtaleOversikt } from "../kjerne/samtaler";
import type { KontekstElement, Send } from "../kjerne/types";

const INGEN: SamtaleOversikt = { samtaler: [], valgt: "", apen: false };
const ingenAbonnement = () => () => {};

type Valg<K> = { send: Send<K>; kontekst: K; feilUtenSlutt: string; kontekstGitt?: boolean };

/** What the capsule tells about: answers that run, and ones that ended and are not read. */
export function jobberFra(samtaler: readonly Samtale[]): readonly BarJobb[] {
  return samtaler.flatMap((s): BarJobb[] => {
    const tur = s.traad.turer.at(-1);
    if (!tur || (s.status !== "kjorer" && (s.lest || (s.status !== "ferdig" && s.status !== "feil")))) return [];
    const tilstand = s.status === "kjorer" ? "jobber" : (s.status as "ferdig" | "feil");
    return [{ samtaleId: s.id, turId: tur.id, sporsmal: s.tittel, start: s.start, tilstand }];
  }).sort((a, b) => a.start - b.start);
}

/** Null without a store. Hooks run either way, so the bar can have one or not. */
export function useLagerSamtale<K>(lager: SamtaleLager | null, valg: Valg<K>): BarSamtale | null {
  const snap = useSyncExternalStore(lager?.abonner ?? ingenAbonnement, lager?.les ?? (() => INGEN), () => INGEN);
  const siste = useRef(valg);
  siste.current = valg;
  const id = snap.valgt;
  const traad = useMemo(() => snap.samtaler.find((s) => s.id === id)?.traad ?? { id, turer: [] }, [snap, id]);
  const jobber = useMemo(() => jobberFra(snap.samtaler), [snap]);
  const strommer = erOpptatt(snap.samtaler.find((s) => s.id === id));
  const sett = useCallback((samtaleId: string | undefined) => {
    if (samtaleId !== undefined) lager?.merkLest(samtaleId);
  }, [lager]);
  const sporr = useCallback((tekst: string, nestenKommando = false, kontekstListe?: readonly KontekstElement[]) => {
    return lager?.sporr(lager.les().valgt, tekst, { ...siste.current, kontekstListe, nestenKommando }) ?? false;
  }, [lager]);
  const stopp = useCallback((samtaleId?: string) => lager?.stopp(samtaleId ?? lager.les().valgt), [lager]);
  const provIgjen = useCallback((turId: string) => {
    // Chips were given, so the first send had a list: a retry sends the same, also when it was empty.
    const kontekstListe = siste.current.kontekstGitt ? [] : undefined;
    lager?.provIgjen(lager.les().valgt, turId, { ...siste.current, kontekstListe });
  }, [lager]);
  const velg = useCallback((samtaleId: string) => lager?.velg(samtaleId), [lager]);
  if (!lager) return null;
  return { traad, strommer, jobber, sett, sporr, stopp, provIgjen, velg, samtaler: snap.samtaler };
}
