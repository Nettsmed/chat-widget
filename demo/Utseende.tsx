// `?utseende=1`: the looks an app chooses (docs/bar-contract.md § Looks an app chooses), all on at once, with a faked
// recording. Not part of the package.
import { useState } from "react";
import type { AiBarHandle } from "../bar";

export const UTSEENDE = new URLSearchParams(location.search).has("utseende");

const STREK = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" } as const;
const Ikon = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" {...STREK}><path d={d} /></svg>
);
const BOLGE = "M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4";

/** The bar's props, and the control that lies over the pill. */
export function useUtseende(bar: React.RefObject<AiBarHandle | null>, mobil: boolean) {
  const [tar, settTar] = useState(false);
  if (!UTSEENDE) return { props: {}, bolge: null };
  const start = () => { bar.current?.settTekst("Ring Eirik i"); settTar(true); };
  const stopp = () => { bar.current?.settTekst("Ring Eirik i morgen"); settTar(false); };
  const knapp = (klasse: string, navn: string, d: string, trykk: () => void) => (
    <button type="button" className={`cw-bar-icon ${klasse}`} aria-label={navn} onClick={trykk}><Ikon d={d} /></button>
  );
  return {
    props: {
      arkFelt: { radius: "28px" },
      feltStart: mobil ? knapp("demo-pluss", "Legg til kontekst", "M5 12h14M12 5v14", () => {}) : null,
      feltVerktoy: knapp("demo-mic", "Snakk", BOLGE, start),
      skjulTomSend: true,
      arkTom: <div className="demo-hilsen"><h2>Hva kan jeg hjelpe med?</h2></div>,
      arkBunn: "24px",
      pilleRom: 54,
      bevegelse: "livlig" as const,
      opptak: tar ? {
        tekst: <>Ring Eirik <i>i</i></>,
        rad: <span className="demo-opptak"><span>0:03</span><button type="button" onClick={stopp}>Stopp</button></span>,
      } : undefined,
    },
    bolge: mobil ? (
      <button type="button" className="demo-bolge" aria-label="Trykk og snakk"
        onClick={() => { void bar.current?.apne(); start(); }}><Ikon d={BOLGE} /></button>
    ) : null,
  };
}
