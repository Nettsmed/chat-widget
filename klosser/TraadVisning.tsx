"use client";
// The thread above the bar: question, status lines, the answer as it streams, app-drawn data parts, «Stoppet»,
// and the error line with «Prøv igjen». Stays at the bottom while streaming; scrolled up, it stays put and offers
// «Nytt svar». Not a live region: the answer would be read again on every chunk. The status region of the field row
// (`useTraadMelding`) says what a screen reader needs.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject, type ReactNode } from "react";
import { MessageText } from "../src/MessageText";
import { EgenSideIkon, HoydeIkon, LukkIkon, PilNedIkon } from "./ikoner";
import { ikkeGjenta } from "./tast";
import type { TraadTekster } from "./tekster";
import { erAktiv, type BarDataDel, type BarTraad, type BarTur } from "../kjerne/traad";
import type { KontekstElement } from "../kjerne/types";
import { useStaINederst } from "./useStaINederst";

/** Draws an app-defined `data` part. `nestenKommando` true: show it, but hold any action until the user confirms. */
export type RenderData = (
  del: BarDataDel, info: { tur: BarTur; nestenKommando: boolean; ferdigUtenSyn: boolean },
) => ReactNode;

/**
 * Draws an answer's text in place of the package's own markdown. Whatever it returns is all that is drawn, also
 * nothing: the package never falls back to its own renderer, so no link or image of its own can appear.
 */
export type RenderTekst = (tekst: string, info: { tur: BarTur }) => ReactNode;

type Props = {
  traad: BarTraad;
  tekster: TraadTekster;
  renderData?: RenderData | undefined;
  renderTekst?: RenderTekst | undefined;
  provIgjen: (turId: string) => void;
  /** Draws what a question was sent with, above it. Without it the question stands alone. */
  sendtMed?: ((kontekst: readonly KontekstElement[]) => ReactNode) | undefined;
  /** With a conversation store: hides the thread and leaves the running answer running. */
  skjul?: (() => void) | undefined;
  /** Desktop: closes the thread. ✕, last in the row over it. */
  lukk?: (() => void) | undefined;
  /** Desktop: the thread takes a part of the page, and can be made larger while there is more of it to see. */
  hoyde?: { stor: boolean; veksle: () => void } | undefined;
  /** Desktop: opens the conversation on a page of its own. */
  egenSide?: (() => void) | undefined;
  /** Desktop, `traadKort`: the thread is a card. «Skjul» stands in the row over it, and the app's own controls beside it. */
  kort?: { hode?: ReactNode; verktoy?: ReactNode; stil?: CSSProperties } | undefined;
  /** The toast is up over the top of the open sheet: the thread starts below it. */
  varselOppe?: boolean | undefined;
};

function Statuser({ tur, tekster }: { tur: BarTur; tekster: TraadTekster }) {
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
        <div key={i} className="cw-bar-data" data-navn={d.navn}>
          {renderData(d, { tur, nestenKommando, ferdigUtenSyn: tur.ferdigUtenSyn === true })}
        </div>
      )) : null}
      {tur.tilstand === "stoppet" ? <div className="cw-bar-stopped">{tekster.stoppet}</div> : null}
      {tur.tilstand === "feil" ? (
        <div className="cw-bar-error" role="alert">
          <span>{tur.feil}</span>
          {tur.kanProvesIgjen === false ? null : (
            <button type="button" className="cw-bar-button" onClick={() => provIgjen(tur.id)}
              onKeyDown={ikkeGjenta}>
              {tekster.provIgjen}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The padding the toast needs comes and goes with it. A thread the user has scrolled keeps its place: the scroll
 * position moves with the padding.
 */
function useRomForVarsel(ref: RefObject<HTMLElement | null>, oppe: boolean) {
  const gitt = useRef(0); // the room given while the toast is up
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (oppe && gitt.current === 0) {
      gitt.current = parseFloat(getComputedStyle(el).paddingTop) - 12; // beyond the thread's own 12px
      if (el.scrollTop > 0) el.scrollTop += gitt.current;
    } else if (!oppe && gitt.current > 0) {
      if (el.scrollTop > 0) el.scrollTop -= gitt.current;
      gitt.current = 0;
    }
  }, [ref, oppe]);
}

/** Whether the thread has more than it shows. Read again when the text grows, and when the window or the thread does. */
function useMerEnnVises(ref: RefObject<HTMLElement | null>, innhold: unknown, aktiv: boolean): boolean {
  const [mer, settMer] = useState(false);
  const les = useCallback(() => {
    const el = ref.current;
    if (el) settMer(el.scrollHeight > el.clientHeight + 1);
  }, [ref]);
  useLayoutEffect(() => { if (aktiv) les(); }, [les, innhold, aktiv]);
  useEffect(() => {
    if (!ref.current || !aktiv || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(les);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref, les, aktiv]);
  return mer;
}

/** The row over the bar's thread on a computer: a page of its own, larger or smaller, and ✕. In a card also the app's. */
function Topp({ tekster, hoyde, egenSide, lukk, kort, skjul }: Pick<Props, "tekster" | "hoyde" | "egenSide" | "lukk" | "kort" | "skjul">) {
  const hoydeNavn = hoyde?.stor ? tekster.mindre : tekster.storre;
  return (
    <div className="cw-bar-thread-topp">
      {kort ? <div className="cw-bar-thread-hode">{kort.hode}</div> : null}
      {skjul ? (
        <button type="button" className="cw-bar-skjul" onClick={skjul}>{tekster.skjulJobb}</button>
      ) : null}
      {kort?.verktoy}
      {egenSide ? (
        <button type="button" className="cw-bar-icon" aria-label={tekster.egenSide} title={tekster.egenSide}
          onClick={egenSide}><EgenSideIkon /></button>
      ) : null}
      {hoyde ? (
        <button type="button" className="cw-bar-icon" aria-label={hoydeNavn} title={hoydeNavn}
          onClick={hoyde.veksle} onKeyDown={ikkeGjenta}><HoydeIkon stor={hoyde.stor} /></button>
      ) : null}
      {lukk ? (
        <button type="button" className="cw-bar-icon cw-bar-thread-lukk" aria-label={tekster.lukk}
          title={tekster.lukk} onClick={lukk}><LukkIkon /></button>
      ) : null}
    </div>
  );
}

export function Traad({
  traad, tekster, renderData, renderTekst, provIgjen, sendtMed, skjul, lukk, hoyde, egenSide, kort, varselOppe = false,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mer = useMerEnnVises(ref, traad, hoyde !== undefined);
  // Large stays large, also when all of it shows: the way back must not go away.
  const visHoyde = hoyde && (mer || hoyde.stor) ? hoyde : undefined;
  const { visNyttSvar, tilBunns } = useStaINederst(ref, traad);
  useRomForVarsel(ref, varselOppe);
  const antall = traad.turer.length;
  // A new question always follows again, like the widget's send.
  useEffect(() => { if (antall > 0) tilBunns(); }, [antall, tilBunns]);
  const skjulNaa = skjul && traad.turer.some(erAktiv) ? skjul : undefined;
  return (
    <div className="cw-bar-thread-wrap" style={kort?.stil}>
      {lukk || egenSide || visHoyde || kort ? (
        <Topp tekster={tekster} hoyde={visHoyde} egenSide={egenSide} lukk={lukk} kort={kort}
          skjul={kort ? skjulNaa : undefined} />
      ) : null}
      <div ref={ref} className="cw-bar-thread" data-stor={hoyde?.stor ? "true" : undefined} data-varsel={varselOppe ? "true" : undefined} role="log" aria-label={tekster.arkTittel} aria-live="off">
        {traad.turer.map((tur) => (
          <div key={tur.id} className="cw-bar-turn">
            {tur.kontekst?.length && sendtMed ? (
              <div className="cw-bar-sent">
                {sendtMed(tur.kontekst)}
                <div className="cw-bar-message" data-rolle="bruker">{tur.sporsmal}</div>
              </div>
            ) : <div className="cw-bar-message" data-rolle="bruker">{tur.sporsmal}</div>}
            <Svar tur={tur} tekster={tekster} renderData={renderData} renderTekst={renderTekst}
              provIgjen={provIgjen} />
          </div>
        ))}
      </div>
      {skjulNaa && !kort ? (
        <div className="cw-bar-bg">
          <button type="button" className="cw-bar-button" onClick={skjulNaa}>{tekster.skjulJobb}</button>
        </div>
      ) : null}
      {visNyttSvar ? (
        <button type="button" className="cw-bar-jump" onClick={tilBunns}><PilNedIkon />{tekster.nyttSvar}</button>
      ) : null}
    </div>
  );
}
