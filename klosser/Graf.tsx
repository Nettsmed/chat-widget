"use client";
// A chart in an answer (docs/graf.md): SVG and tokens, no library. What a point says stands on a line above the plot and
// follows the pointer, a finger and the arrow keys, so nothing floats outside the thread. The table holds every number.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { GrafData } from "../kjerne/graf";
import { akseSteg, etiketter, iVisning, linjestykker, skrivAkse, skrivDato, skrivVerdi, tidspunkt } from "./graf-tegning";

/** A shared part has no text of its own: the app gives every one. */
export type GrafTekster = {
  /** Opens the table with every number. */
  visTabell: string;
  /** A value that is missing. */
  ingenVerdi: string;
  /** Some points were left out. */
  utvalg: (vist: number, totalt: number) => string;
};

export type GrafProps = {
  graf: GrafData;
  /** For numbers and dates, e.g. «nb-NO». */
  sprak: string;
  tekster: GrafTekster;
};

const HOYDE = 180;
const TOPP = 8;
const BUNN = 24;

function useBredde() {
  const ref = useRef<HTMLDivElement>(null);
  const [bredde, setBredde] = useState(480);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(([e]) => { if (e && e.contentRect.width > 0) setBredde(Math.round(e.contentRect.width)); });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, bredde] as const;
}

type Skriv = { verdi: (v: number | null) => string; akse: (n: number) => string; kort: (x: string) => string; hel: (x: string) => string };

function skriver({ graf, sprak, tekster }: GrafProps): Skriv {
  const dato = graf.akse === "tid" ? skrivDato(graf, sprak) : { kort: (x: string) => x, hel: (x: string) => x };
  return {
    ...dato, akse: (n) => skrivAkse(n, graf.enhet, sprak),
    verdi: (v) => (v === null ? tekster.ingenVerdi : skrivVerdi(v, graf.enhet, sprak)),
  };
}

const Merke = ({ i }: { i: number }) => <span className="cw-graf-merke" data-serie={i} aria-hidden="true" />;

function Tidsgraf({ graf, skriv }: { graf: GrafData; skriv: Skriv }) {
  const [ref, bredde] = useBredde();
  const siste = graf.punkter.length - 1;
  const [valgt, setValgt] = useState(siste);
  const aktiv = Math.min(valgt, siste);
  const soyler = graf.graftype === "soyle";
  const verdier = graf.punkter.map((p) => p.verdier.map((v) => (v === null ? null : iVisning(v, graf.enhet))));
  const steg = akseSteg(verdier.flat().filter((v) => v !== null), soyler);
  const [min, maks] = [steg[0]!, steg.at(-1)!];
  const venstre = Math.max(...steg.map((s) => skriv.akse(s).length)) * 6.6 + 10;
  const flate = Math.max(bredde - venstre - 6, 40);
  const y = (v: number) => TOPP + (1 - (v - min) / (maks - min)) * (HOYDE - TOPP - BUNN);

  const plass = flate / graf.punkter.length;
  const tider = graf.punkter.map((p) => tidspunkt(p.x));
  const spenn = tider[siste]! - tider[0]!;
  const xer = graf.punkter.map((_, i) => (soyler || spenn === 0
    ? venstre + plass * (i + 0.5) : venstre + 6 + ((tider[i]! - tider[0]!) / spenn) * (flate - 18)));
  const soyle = Math.max(1, Math.min(28, (plass * 0.72) / graf.serier.length));
  const merket = etiketter(xer, Math.max(...graf.punkter.map((p) => skriv.kort(p.x).length)) * 6.6 + 10);

  const pek = (e: PointerEvent<HTMLDivElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setValgt(xer.reduce((best, xi, i) => (Math.abs(xi - x) < Math.abs(xer[best]! - x) ? i : best), 0));
  };
  const tast = (e: KeyboardEvent) => {
    const til = { ArrowLeft: aktiv - 1, ArrowDown: aktiv - 1, ArrowRight: aktiv + 1, ArrowUp: aktiv + 1, Home: 0, End: siste }[e.key];
    if (til === undefined) return;
    e.preventDefault();
    setValgt(Math.max(0, Math.min(siste, til)));
  };
  const punkt = graf.punkter[aktiv]!;
  const lest = `${skriv.hel(punkt.x)}: ${graf.serier.map((s, i) =>
    `${graf.serier.length > 1 ? `${s.navn} ` : ""}${skriv.verdi(punkt.verdier[i] ?? null)}`).join(", ")}`;

  return (
    <>
      <p className="cw-graf-avlest" aria-hidden="true">
        <span>{skriv.hel(punkt.x)}</span>
        {graf.serier.map((s, i) => (
          <span key={i} className="cw-graf-verdi">
            {graf.serier.length > 1 ? <><Merke i={i} />{s.navn} </> : null}<strong>{skriv.verdi(punkt.verdier[i] ?? null)}</strong>
          </span>
        ))}
      </p>
      <div ref={ref} className="cw-graf-flate" tabIndex={0} role="slider" aria-label={graf.tittel} aria-valuemin={1}
        aria-valuemax={siste + 1} aria-valuenow={aktiv + 1} aria-valuetext={lest} onKeyDown={tast} onPointerMove={pek} onPointerDown={pek}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setValgt(siste); }}>
        <svg width={bredde} height={HOYDE} viewBox={`0 0 ${bredde} ${HOYDE}`} aria-hidden="true">
          {steg.map((s) => (
            <g key={s}>
              <line className="cw-graf-rute" data-null={s === 0 ? "true" : undefined} x1={venstre} x2={bredde} y1={y(s)} y2={y(s)} />
              <text className="cw-graf-tall" x={venstre - 8} y={y(s) + 4} textAnchor="end">{skriv.akse(s)}</text>
            </g>
          ))}
          {soyler ? null : <line className="cw-graf-sikte" x1={xer[aktiv]} x2={xer[aktiv]} y1={TOPP} y2={HOYDE - BUNN} />}
          {soyler ? verdier.map((rad, i) => rad.map((v, s) => (v === null ? null : (
            <rect key={`${i}-${s}`} className="cw-graf-soyle" data-serie={s} data-aktiv={i === aktiv ? "true" : undefined}
              x={xer[i]! + (s - graf.serier.length / 2) * soyle + 0.5} width={Math.max(soyle - 1, 1)}
              y={Math.min(y(v), y(0))} height={Math.abs(y(v) - y(0))} rx={Math.min(2, soyle / 3)} />
          )))) : graf.serier.map((_, s) => {
            const yer = verdier.map((rad) => (rad[s] == null ? null : y(rad[s])));
            // A dot on every point as long as they stand apart; a point with a gap on both sides is only seen as a dot.
            const prikk = (i: number) => yer[i] != null
              && (i === aktiv || plass >= 14 || ((yer[i - 1] ?? null) === null && (yer[i + 1] ?? null) === null));
            return (
              <g key={s} data-serie={s}>
                {linjestykker(xer, yer).map((d) => <path key={d} className="cw-graf-linje" data-serie={s} d={d} />)}
                {yer.map((yi, i) => (prikk(i)
                  ? <circle key={i} className="cw-graf-prikk" data-serie={s} cx={xer[i]} cy={yi!} r={i === aktiv ? 5 : 3} /> : null))}
              </g>
            );
          })}
          {graf.punkter.map((p, i) => (merket.has(i) ? (
            <text key={i} className="cw-graf-tall" x={Math.min(xer[i]!, bredde - skriv.kort(p.x).length * 3.3)} y={HOYDE - 6}
              textAnchor="middle">{skriv.kort(p.x)}</text>
          ) : null))}
        </svg>
      </div>
    </>
  );
}

function Navnegraf({ graf, skriv }: { graf: GrafData; skriv: Skriv }) {
  const alle = graf.punkter.flatMap((p) => p.verdier.filter((v) => v !== null));
  const min = Math.min(0, ...alle);
  const spenn = Math.max(0, ...alle) - min || 1;
  return (
    <>
      {graf.serier.length > 1 ? (
        <p className="cw-graf-avlest">{graf.serier.map((s, i) => <span key={i}><Merke i={i} />{s.navn}</span>)}</p>
      ) : null}
      <ul className="cw-graf-navn">
        {graf.punkter.map((p, i) => (
          <li key={i}>
            <span className="cw-graf-navnet">{p.x}</span>
            {p.verdier.map((v, s) => (
              <span key={s} className="cw-graf-rad">
                <span className="cw-graf-spor" aria-hidden="true">
                  {v === null ? null : <span className="cw-graf-strek" data-serie={s}
                    style={{ left: `${((Math.min(v, 0) - min) / spenn) * 100}%`, width: `${(Math.abs(v) / spenn) * 100}%` }} />}
                </span>
                <span className="cw-graf-verdi">
                  {graf.serier.length > 1 ? <span className="cw-graf-skjult">{graf.serier[s]!.navn} </span> : null}{skriv.verdi(v)}
                </span>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

export function Graf(props: GrafProps) {
  const { graf, tekster } = props;
  const skriv = skriver(props);
  const id = useId();
  return (
    <section className="cw-graf" aria-labelledby={id}>
      <h3 id={id} className="cw-graf-tittel">{graf.tittel}</h3>
      {graf.akse === "tid" ? <Tidsgraf graf={graf} skriv={skriv} /> : <Navnegraf graf={graf} skriv={skriv} />}
      {graf.totalt === undefined ? null : <p className="cw-graf-note">{tekster.utvalg(graf.punkter.length, graf.totalt)}</p>}
      <details className="cw-graf-tabell">
        <summary>{tekster.visTabell}</summary>
        <div>
          <table>
            <thead><tr><th scope="col">{graf.akseNavn}</th>{graf.serier.map((s, i) => <th key={i} scope="col">{s.navn}</th>)}</tr></thead>
            <tbody>
              {graf.punkter.map((p, i) => (
                <tr key={i}><th scope="row">{skriv.hel(p.x)}</th>{p.verdier.map((v, s) => <td key={s}>{skriv.verdi(v)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
