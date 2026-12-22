"use client";
// The thread above the bar: question, status lines, the answer as it streams, app-drawn data parts, «Stoppet»,
// and the error line with «Prøv igjen». Stays at the bottom while streaming; scrolled up, it stays put and offers
// «Nytt svar». Not a live region: the answer would be read again on every chunk. The status region of the field row
// (`useTraadMelding`) says what a screen reader needs.
import { useEffect, useRef, type ReactNode } from "react";
import { MessageText } from "../src/MessageText";
import { SendteBrikker } from "./KontekstBrikker";
import { PilNedIkon } from "./ikoner";
import type { BarTekster } from "./tekster";
import { erAktiv, type BarDataDel, type BarTraad, type BarTur } from "./traad";
import { useStaINederst } from "./useStaINederst";

/** Draws an app-defined `data` part. `nestenKommando` true: show it, but hold any action until the user confirms. */
export type RenderData = (del: BarDataDel, info: { tur: BarTur; nestenKommando: boolean }) => ReactNode;

/**
 * Draws an answer's text in place of the package's own markdown. Whatever it returns is all that is drawn, also
 * nothing: the package never falls back to its own renderer, so no link or image of its own can appear.
 */
export type RenderTekst = (tekst: string, info: { tur: BarTur }) => ReactNode;

type Props = {
  traad: BarTraad;
  tekster: BarTekster;
  renderData?: RenderData | undefined;
  renderTekst?: RenderTekst | undefined;
  provIgjen: (turId: string) => void;
};

function Statuser({ tur, tekster }: { tur: BarTur; tekster: BarTekster }) {
  const venter = tur.tilstand === "venter" && tur.statuser.length === 0;
  if (!venter && tur.statuser.length === 0) return null;
  const naa = erAktiv(tur) && !tur.tekst;
  return (
    <ul className="cw-bar-steps">
      {venter ? <li data-aktiv="true">{tekster.tenker}</li> : tur.statuser.map((s, i) => (
        <li key={i} data-aktiv={naa && i === tur.statuser.length - 1 ? "true" : undefined}>{s}</li>
      ))}
    </ul>
  );
}

function Svar({ tur, tekster, renderData, renderTekst, provIgjen }: { tur: BarTur } & Omit<Props, "traad">) {
  const nestenKommando = tur.nestenKommando ?? false;
  return (
    <div className="cw-bar-message" data-rolle="assistent" data-tilstand={tur.tilstand}>
      <Statuser tur={tur} tekster={tekster} />
      {tur.tekst ? (
        <div className="cw-bar-svar" data-strommer={tur.tilstand === "strommer" ? "true" : undefined}>
          {renderTekst ? renderTekst(tur.tekst, { tur }) : <MessageText text={tur.tekst} tone="bot" />}
          {tur.tilstand === "strommer" ? <span className="cw-bar-caret" aria-hidden="true" /> : null}
        </div>
      ) : null}
      {renderData ? tur.data.map((d, i) => (
        <div key={i} className="cw-bar-data" data-navn={d.navn}>{renderData(d, { tur, nestenKommando })}</div>
      )) : null}
      {tur.tilstand === "stoppet" ? <div className="cw-bar-stopped">{tekster.stoppet}</div> : null}
      {tur.tilstand === "feil" ? (
        <div className="cw-bar-error" role="alert">
          <span>{tur.feil}</span>
          {tur.kanProvesIgjen === false ? null : (
            <button type="button" className="cw-bar-button" onClick={() => provIgjen(tur.id)}
              onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}>
              {tekster.provIgjen}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function Traad({ traad, tekster, renderData, renderTekst, provIgjen }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { visNyttSvar, tilBunns } = useStaINederst(ref, traad);
  const antall = traad.turer.length;
  // A new question always follows again, like the widget's send.
  useEffect(() => { if (antall > 0) tilBunns(); }, [antall, tilBunns]);
  return (
    <div className="cw-bar-thread-wrap">
      <div ref={ref} className="cw-bar-thread" role="log" aria-label={tekster.arkTittel} aria-live="off">
        {traad.turer.map((tur) => (
          <div key={tur.id} className="cw-bar-turn">
            {tur.kontekst?.length ? (
              <div className="cw-bar-sent">
                <SendteBrikker liste={tur.kontekst} tekster={tekster} />
                <div className="cw-bar-message" data-rolle="bruker">{tur.sporsmal}</div>
              </div>
            ) : <div className="cw-bar-message" data-rolle="bruker">{tur.sporsmal}</div>}
            <Svar tur={tur} tekster={tekster} renderData={renderData} renderTekst={renderTekst}
              provIgjen={provIgjen} />
          </div>
        ))}
      </div>
      {visNyttSvar ? (
        <button type="button" className="cw-bar-jump" onClick={tilBunns}><PilNedIkon />{tekster.nyttSvar}</button>
      ) : null}
    </div>
  );
}
