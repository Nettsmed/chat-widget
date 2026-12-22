"use client";
// The toast for an answer that ended off screen: «Ferdig: … Åpne» for 6 seconds. The region is in the page before
// its text, so a screen reader announces the text when it arrives.
import { useEffect, useState } from "react";
import { kortTittel } from "./jobber";
import type { SamtaleLager, SamtaleVarsel } from "./samtaler";
import type { BarTekster } from "./tekster";

export const VARSEL_MS = 6000;

export function Varsel({ lager, tekster }: { lager: SamtaleLager; tekster: BarTekster }) {
  const [varsel, settVarsel] = useState<{ v: SamtaleVarsel; nr: number } | null>(null);
  useEffect(() => lager.abonnerVarsel((v) => settVarsel((n) => ({ v, nr: (n?.nr ?? 0) + 1 }))), [lager]);
  useEffect(() => {
    if (!varsel) return;
    const t = setTimeout(() => settVarsel(null), VARSEL_MS);
    return () => clearTimeout(t);
  }, [varsel]);
  const tekst = varsel
    ? (varsel.v.status === "feil" ? tekster.varselFeil : tekster.varselFerdig)
      .replaceAll("{tittel}", kortTittel(varsel.v.tittel))
    : "";
  return (
    <div className="cw-bar-varsel" role="status">
      {varsel ? (
        <div key={varsel.nr} className="cw-bar-varsel-boks" data-status={varsel.v.status}>
          <span>{tekst}</span>
          <button type="button" className="cw-bar-link"
            onClick={() => { lager.apne(varsel.v.samtaleId); settVarsel(null); }}>
            {tekster.varselApne}
          </button>
        </div>
      ) : null}
    </div>
  );
}
