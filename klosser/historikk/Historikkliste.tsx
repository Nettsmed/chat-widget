"use client";
// The list of earlier conversations: grouped by when, searchable by what was asked, and each can be opened or deleted.
// The same in the bar's box, in the phone's sheet and beside the conversation on a page.
import { useEffect, useRef, useState, type Ref } from "react";
import { SlettIkon } from "../ikoner";
import { fyllTekst, type HistorikkTekster } from "../tekster";
import { grupper, sokRader, tidTekst, type HistorikkRad } from "./gruppering";
import type { HistorikkStyring } from "./useHistorikk";

/** Fewer than this are read faster than they are searched. */
const SOK_FRA = 6;

type Props = {
  styring: HistorikkStyring;
  /** The conversation shown now. */
  aktivId: string | undefined;
  kanSlettes: boolean;
  tekster: HistorikkTekster;
  /** One was opened. */
  valgt: () => void;
  listeRef?: Ref<HTMLDivElement>;
  /** For tests. */
  naa?: number;
};

function Bekreft({ rad, tekster, slett, avbryt }: {
  rad: HistorikkRad; tekster: HistorikkTekster; slett: () => void; avbryt: () => void;
}) {
  const nei = useRef<HTMLButtonElement>(null);
  useEffect(() => nei.current?.focus({ preventScroll: true }), []);
  const sporsmal = fyllTekst(tekster.slettSporsmal, rad.tittel);
  return (
    <div className="cw-hist-bekreft" role="group" aria-label={sporsmal}>
      <span>{sporsmal}</span>
      <button type="button" className="cw-hist-knapp" data-slag="slett" onClick={slett}>{tekster.slett}</button>
      <button ref={nei} type="button" className="cw-hist-knapp" onClick={avbryt}>{tekster.avbryt}</button>
    </div>
  );
}

export function Historikkliste({
  styring, aktivId, kanSlettes, tekster, valgt, listeRef, naa = Date.now(),
}: Props) {
  const [sok, settSok] = useState("");
  const [bekreft, settBekreft] = useState<string | null>(null);
  const { rader, feil, jobber } = styring;
  const apne = async (id: string) => { if (await styring.apne(id)) valgt(); };
  const treff = rader ? sokRader(rader, sok) : [];
  const rad = (r: HistorikkRad) => (bekreft === r.id ? (
    <Bekreft rad={r} tekster={tekster} avbryt={() => settBekreft(null)}
      slett={() => { settBekreft(null); void styring.slett(r.id); }} />
  ) : (
    <>
      <button type="button" className="cw-hist-rad" aria-current={r.id === aktivId ? "true" : undefined}
        aria-busy={jobber === r.id || undefined} onClick={() => void apne(r.id)}>
        <span className="cw-hist-tittel">{r.tittel}</span>
        <time dateTime={new Date(r.sist).toISOString()}>{tidTekst(r.sist, naa, tekster.datosprak)}</time>
      </button>
      {kanSlettes ? (
        <button type="button" className="cw-bar-icon cw-hist-slett" title={tekster.slett}
          aria-label={fyllTekst(tekster.slettRad, r.tittel)} onClick={() => settBekreft(r.id)}><SlettIkon /></button>
      ) : null}
    </>
  ));
  return (
    <div ref={listeRef} className="cw-hist" tabIndex={-1}>
      {rader && rader.length >= SOK_FRA ? (
        <input type="search" className="cw-hist-sok" value={sok} placeholder={tekster.historikkSok}
          aria-label={tekster.historikkSok} onChange={(e) => settSok(e.target.value)} />
      ) : null}
      {feil ? (
        <p className="cw-hist-melding" role="alert">
          {{ hent: tekster.historikkFeil, apne: tekster.historikkApneFeil, slett: tekster.historikkSlettFeil }[feil]}
          {feil === "hent" ? (
            <button type="button" className="cw-hist-knapp" onClick={styring.provIgjen}>{tekster.provIgjen}</button>
          ) : null}
        </p>
      ) : null}
      {!rader && !feil ? <p className="cw-hist-melding">{tekster.historikkHenter}</p> : null}
      {rader?.length === 0 ? <p className="cw-hist-melding">{tekster.historikkTom}</p> : null}
      {rader?.length && !treff.length ? <p className="cw-hist-melding">{tekster.historikkIngenTreff}</p> : null}
      {grupper(treff, naa).map((g) => (
        <section key={g.navn} aria-label={tekster[g.navn]}>
          <h3>{tekster[g.navn]}</h3>
          <ul>{g.rader.map((r) => <li key={r.id}>{rad(r)}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
