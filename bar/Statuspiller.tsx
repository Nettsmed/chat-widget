"use client";
// Desktop: the conversations that run or ended unread, as pills over the bar (docs/bar-contract.md § Background
// conversations). Up to three; the rest fold into «+N».
import { useState } from "react";
import { FerdigIkon } from "../klosser/ikoner";
import { Klokke } from "./Pille";
import type { Samtale } from "../kjerne/samtaler";
import type { BarTekster } from "./tekster";

export const PILLER_SYNLIGE = 3;

/** Running, or ended and not read, and not the conversation on screen: running first, then the newest first. */
export const pillerFra = (samtaler: readonly Samtale[], paaSkjerm: string | null): readonly Samtale[] =>
  samtaler
    .filter((s) => s.id !== paaSkjerm && s.traad.turer.length > 0)
    .filter((s) => s.status === "kjorer" || (!s.lest && ENDT.has(s.status)))
    .sort((a, b) => Number(b.status === "kjorer") - Number(a.status === "kjorer") || b.start - a.start);

const ENDT = new Set<string>(["ferdig", "feil"]);
const NAVN = { kjorer: "pillJobber", ferdig: "pillFerdig", feil: "pillFeil" } as const;
const fyll = (tekst: string, n: string | number, noekkel = "tittel") => tekst.replaceAll(`{${noekkel}}`, String(n));

function Pill({ s, tekster, apne }: { s: Samtale; tekster: BarTekster; apne: (id: string) => void }) {
  const navn = NAVN[s.status as keyof typeof NAVN];
  return (
    <button type="button" className="cw-bar-statuspill" data-status={s.status} title={s.tittel}
      aria-label={navn ? fyll(tekster[navn], s.tittel) : s.tittel} onClick={() => apne(s.id)}>
      {s.status === "kjorer" ? <i className="cw-bar-dot" aria-hidden="true" /> : null}
      <span className="cw-bar-statuspill-tittel">{s.tittel}</span>
      {s.status === "kjorer" ? <Klokke start={s.start} /> : null}
      {s.status === "ferdig" ? <span className="cw-bar-statuspill-ok" aria-hidden="true"><FerdigIkon /></span> : null}
      {s.status === "feil" ? <b className="cw-bar-statuspill-feil" aria-hidden="true">!</b> : null}
    </button>
  );
}

type Props = { piller: readonly Samtale[]; tekster: BarTekster; apne: (id: string) => void };

export function Statuspiller({ piller, tekster, apne }: Props) {
  const [alle, settAlle] = useState(false);
  if (piller.length === 0) return null;
  const rest = piller.length - PILLER_SYNLIGE;
  const vist = alle || rest <= 0 ? piller : piller.slice(0, PILLER_SYNLIGE);
  return (
    <div className="cw-bar-statuspiller" role="group" aria-label={tekster.pillerTittel} data-alle={alle || undefined}>
      {vist.map((s) => <Pill key={s.id} s={s} tekster={tekster} apne={apne} />)}
      {rest > 0 ? (
        <button type="button" className="cw-bar-statuspill-flere" aria-expanded={alle}
          aria-label={fyll(alle ? tekster.pillerFaerre : tekster.pillerFlere, rest, "n")}
          onClick={() => settAlle(!alle)}>
          +{rest}
        </button>
      ) : null}
    </div>
  );
}
