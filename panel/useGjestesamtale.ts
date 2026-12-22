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

export function useGjestesamtale({ kobling, tekster, nokkel, apen, varApen }: Valg) {
  const [lager] = useState(() => lagSamtaleLager());
  const okt = useRef("");
  const oktId = useCallback(() => (okt.current ||= nyOkt()), []);
  const send = useMemo(() => lagSend(kobling, tekster, oktId), [kobling, tekster, oktId]);
  const samtale = useLagerSamtale(lager, { send, kontekst: null, feilUtenSlutt: tekster.brutt })!;
  const { traad, strommer } = samtale;

  // Once, after the first render: the server and the browser draw the same closed panel first.
  const start = useRef({ nokkel, brutt: tekster.brutt, varApen });
  const lest = useRef(false);
  useEffect(() => {
    if (lest.current) return;
    lest.current = true;
    const l = start.current.nokkel === null ? null : lesLagret(start.current.nokkel, start.current.brutt);
    if (!l) return;
    okt.current = l.okt;
    if (l.traad.turer.length > 0) {
      lager.leggInn([{ id: l.traad.id!, traad: l.traad, lest: true }]);
      lager.velg(l.traad.id!);
    }
    if (l.apen) start.current.varApen();
  }, [lager]);

  // Kept when something has ended or opened, and when the page goes away in the middle of an answer.
  const naa = useRef({ traad, apen });
  naa.current = { traad, apen };
  const lagre = useCallback(() => {
    if (nokkel !== null && lest.current) skrivLagret(nokkel, { okt: oktId(), ...naa.current });
  }, [nokkel, oktId]);
  const antall = traad.turer.length;
  useEffect(() => { if (antall > 0 || okt.current) lagre(); }, [lagre, antall, strommer, apen]);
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
  const nytt = samtale.samtaler?.some((s) => !s.lest) ?? false;
  return { ...samtale, nytt, forfra };
}
