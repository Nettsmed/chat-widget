"use client";
// The visitor's one conversation: a store of its own, kept in the tab, on the site's route.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sendFraRute, type RuteValg } from "../kjerne/rute";
import { lagSamtaleLager } from "../kjerne/samtaler";
import type { Send } from "../kjerne/types";
import { useLagerSamtale } from "../klosser/useLagerSamtale";
import { lesLagret, nyOkt, skrivLagret } from "./lagring";
import type { PanelTekster } from "./tekster";

export type Kobling = Pick<RuteValg<null>, "verktoyStatus" | "dataStatus" | "headers" | "grenser"> & {
  /** The site's chat route, made with `createChatHandler`. */
  url: string;
  /** More fields for the body, beside the page. */
  felter?: () => Record<string, unknown>;
};

type Valg = {
  kobling: Kobling | Send<null>;
  tekster: PanelTekster;
  /** The key in the tab's storage; null keeps nothing. */
  nokkel: string | null;
  apen: boolean;
  /** The panel was open on the page before this one. */
  varApen: () => void;
};

/** The page, without its query and hash: they can hold a booking code or an address. */
const side = () => ({ pageUrl: `${location.origin}${location.pathname}`, pageTitle: document.title });

function lagSend(kobling: Kobling | Send<null>, tekster: PanelTekster, oktId: () => string): Send<null> {
  if (typeof kobling === "function") return kobling;
  const { felter, ...rest } = kobling;
  return sendFraRute<null>({ ...rest, tekster, oktId, felter: () => ({ ...side(), ...felter?.() }) });
}

/** An answer that ended while the panel was closed, and how. */
export type Nytt = "klart" | "brutt" | null;

export function useGjestesamtale({ kobling, tekster, nokkel, apen, varApen }: Valg) {
  const [lager] = useState(() => lagSamtaleLager());
  const okt = useRef("");
  const oktId = useCallback(() => (okt.current ||= nyOkt()), []);
  const send = useMemo(() => lagSend(kobling, tekster, oktId), [kobling, tekster, oktId]);
  const samtale = useLagerSamtale(lager, { send, kontekst: null, feilUtenSlutt: tekster.brutt })!;
  const { traad, strommer } = samtale;
  const vist = samtale.samtaler?.find((s) => s.id === traad.id);
  const lest = vist?.lest !== false;
  const nytt: Nytt = lest ? null : vist?.status === "feil" ? "brutt" : "klart";

  const siste = useRef({ traad, apen, lest, nokkel, brutt: tekster.brutt, varApen });
  siste.current = { traad, apen, lest, nokkel, brutt: tekster.brutt, varApen };

  /** What this tab has kept, in place of what is here. */
  const hentInn = useCallback((): boolean => {
    const { nokkel: n, brutt } = siste.current;
    const l = n === null ? null : lesLagret(n, brutt);
    if (!l) return false;
    okt.current = l.okt;
    lager.fjern(lager.les().valgt);
    if (l.traad.turer.length > 0) lager.leggInn([{ id: l.traad.id!, traad: l.traad, lest: l.lest }]);
    lager.velg(l.traad.id!);
    return l.apen;
  }, [lager]);

  // Once, after the first render: the server and the browser draw the same closed panel first. The Back button can
  // bring this page as it was left, and the conversation went on elsewhere since.
  const startet = useRef(false);
  useEffect(() => {
    if (!startet.current) {
      startet.current = true;
      if (hentInn()) siste.current.varApen();
    }
    const tilbake = (e: PageTransitionEvent) => { if (e.persisted) hentInn(); };
    addEventListener("pageshow", tilbake);
    return () => removeEventListener("pageshow", tilbake);
  }, [hentInn]);

  // Kept when something has ended, been read or opened, and when the page goes away in the middle of an answer. A
  // visitor who has asked nothing leaves nothing.
  const lagre = useCallback(() => {
    const { nokkel: n, ...naa } = siste.current;
    if (n === null || !startet.current || (naa.traad.turer.length === 0 && !okt.current)) return;
    skrivLagret(n, { okt: oktId(), traad: naa.traad, apen: naa.apen, lest: naa.lest });
  }, [oktId]);
  const antall = traad.turer.length;
  useEffect(lagre, [lagre, antall, strommer, apen, lest]);
  useEffect(() => {
    addEventListener("pagehide", lagre);
    return () => removeEventListener("pagehide", lagre);
  }, [lagre]);

  // On screen or not decides whether an answer that ends is news on the corner button.
  const id = traad.id!;
  useEffect(() => {
    lager.settSynlig(apen ? id : null);
    return () => lager.settSynlig(null);
  }, [lager, apen, id]);
  useEffect(() => () => lager.avslutt(), [lager]);

  const forfra = useCallback(() => {
    lager.fjern(lager.les().valgt);
    okt.current = nyOkt();
  }, [lager]);
  return { ...samtale, nytt, forfra };
}
