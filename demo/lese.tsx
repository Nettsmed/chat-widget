// Demo page for the reading format: an invented agreement and an invented help article (`npm run demo`, /lese.html).
import { StrictMode, useCallback, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Lesehjelp, LESE_NORSK } from "../lese";
import "../lese/lese.css";
import { DOKER, type Del, type DokId } from "./lese-innhold";
import { lagSend, type Utfall } from "./lese-rute";
import "./lese-side.css";

const UTFALL: [Utfall, string][] = [["svar", "Svar: vanlig"], ["brutt", "Svar: brytes"], ["feil", "Svar: feiler"]];

function Seksjon({ del, avtale }: { del: Del; avtale: boolean }) {
  const Liste = del.steg ? "ol" : "div";
  return (
    <section>
      <h2>{del.tittel}</h2>
      <Liste className={avtale ? "punkter" : undefined}>
        {del.punkter.map((p) => {
          const tall = avtale ? <span className="nr">{p.id.slice(1).replace("-", ".")}</span> : null;
          return del.steg
            ? <li key={p.id} id={p.id}>{p.tekst}</li>
            : <p key={p.id} id={p.id}>{tall}{avtale ? <span>{p.tekst}</span> : p.tekst}</p>;
        })}
      </Liste>
    </section>
  );
}

function Dokument({ id, utfall }: { id: DokId; utfall: () => Utfall }) {
  const dok = DOKER[id];
  const ark = useRef<HTMLElement>(null);
  const send = useMemo(() => lagSend(dok, utfall), [dok, utfall]);
  const tekster = useMemo(() => ({ ...LESE_NORSK, ...dok.panel }), [dok]);
  const avtale = id === "avtale";
  return (
    <div className="flate" data-dok={id}>
      <article ref={ark} className="ark">
        <header>
          <p className="linje">{dok.linje}</p>
          <h1>{dok.tittel}</h1>
          <p className="tips">
            <span className="mus">Marker tekst for å spørre om den.</span>
            <span className="finger">Hold fingeren på et ord for å markere og spørre.</span>
          </p>
        </header>
        {dok.deler.map((d) => <Seksjon key={d.id} del={d} avtale={avtale} />)}
        <footer {...(avtale ? { "data-signering": "" } : {})}>{dok.slutt}</footer>
        <Lesehjelp dokument={ark} kobling={send} handlinger={dok.handlinger} startforslag={dok.start}
          tekster={tekster} sprak="nb" lagring={id} {...(avtale ? { viker: "[data-signering]" } : {})} />
      </article>
    </div>
  );
}

function Demo() {
  const fraHash = (): DokId => (location.hash === "#hjelp" ? "hjelp" : "avtale");
  const [id, settId] = useState<DokId>(fraHash);
  const [utfall, settUtfall] = useState<Utfall>("svar");
  const naa = useRef(utfall);
  naa.current = utfall;
  const les = useCallback(() => naa.current, []);
  const velg = (d: DokId) => { settId(d); history.replaceState(null, "", `#${d}`); scrollTo(0, 0); };
  return (
    <>
      <div className="stripe">
        <nav aria-label="Dokument">
          {(Object.keys(DOKER) as DokId[]).map((d) => (
            <button key={d} type="button" aria-pressed={d === id} onClick={() => velg(d)}>{DOKER[d].navn}</button>
          ))}
        </nav>
        <label htmlFor="utfall"><span className="sr">Svaret i demoen</span>
          <select id="utfall" value={utfall} onChange={(e) => settUtfall(e.target.value as Utfall)}>
            {UTFALL.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        <p>Demo med ferdigskrevne svar</p>
      </div>
      <Dokument key={id} id={id} utfall={les} />
    </>
  );
}

const rot = document.getElementById("root");
if (rot) createRoot(rot).render(<StrictMode><Demo /></StrictMode>);
