"use client";
// Mobile, sheet hidden: the pill that opens it, and the status capsule for an answer that runs or has just ended.
import { useEffect, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { FerdigIkon, GnistIkon } from "../klosser/ikoner";
import { kapselFor, kortTittel, mmss, type BarJobb, type KapselTilstand } from "../kjerne/jobber";
import type { BarTekster } from "./tekster";

/** Time since `start`, once a second. */
export function Klokke({ start }: { start: number }) {
  const [naa, settNaa] = useState(() => Date.now());
  useEffect(() => {
    settNaa(Date.now());
    const t = setInterval(() => settNaa(Date.now()), 1000);
    return () => clearInterval(t);
  }, [start]);
  return <small className="cw-bar-ref">{mmss(naa - start)}</small>;
}

type KapselProps = { tilstand: KapselTilstand; tekster: BarTekster; apne: (jobb: BarJobb) => void };

const kapselOrd = ({ jobb }: KapselTilstand, tekster: BarTekster) =>
  ({ jobber: tekster.kapselJobber, ferdig: tekster.kapselFerdig, feil: tekster.kapselFeil })[jobb.tilstand];

const kapselTittel = ({ jobb, antall }: KapselTilstand, tekster: BarTekster) =>
  antall > 1 ? `${antall} ${tekster.kapselFlere}` : kortTittel(jobb.sporsmal);

/** The capsule's accessible name (the question is cut at TITTEL_MAKS characters, as in the sheet's list). */
const kapselNavn = (t: KapselTilstand, tekster: BarTekster) =>
  t.antall > 1 ? kapselTittel(t, tekster) : `${kapselOrd(t, tekster)}: ${kapselTittel(t, tekster)}`;

function Kapsel({ tilstand, tekster, apne }: KapselProps) {
  const { jobb, antall } = tilstand;
  const flere = antall > 1;
  const ord = kapselOrd(tilstand, tekster);
  return (
    <button type="button" className="cw-bar-capsule" data-tilstand={jobb.tilstand} aria-haspopup="dialog"
      aria-label={kapselNavn(tilstand, tekster)} onClick={() => apne(jobb)}>
      {/* The mark and the word are one item, the first of the line: it is cut by an ellipsis before it can wrap. */}
      <span className="cw-bar-cap-ord">
        {jobb.tilstand === "jobber" ? <i className="cw-bar-dot" aria-hidden="true" /> : null}
        {jobb.tilstand === "ferdig" ? <FerdigIkon /> : null}
        {jobb.tilstand === "feil" ? <b aria-hidden="true">!</b> : null}
        <span>{flere ? kapselTittel(tilstand, tekster) : ord}</span>
      </span>
      {jobb.tilstand === "jobber" ? <Klokke start={jobb.start} /> : null}
    </button>
  );
}

type Props = {
  pilleRef: RefObject<HTMLButtonElement | null>;
  innebygd: boolean;
  /** Room (px) at the right end for a control the app lays over it. */
  rom?: number | undefined;
  tekster: BarTekster;
  jobber: readonly BarJobb[];
  fokuser: () => void;
  apneJobb: (jobb: BarJobb) => void;
};

export function Pille({ pilleRef, innebygd, rom, tekster, jobber, fokuser, apneJobb }: Props) {
  const kapsel = kapselFor(jobber);
  const kort = tekster.mobilPilleKort;
  const melding = kapsel && kapsel.antall === 1 && kapsel.jobb.tilstand !== "jobber" ? kapselNavn(kapsel, tekster) : "";
  const klasse = innebygd ? "cw-bar-pill cw-bar-pill--innebygd" : "cw-bar-pill";
  return (
    <div className="cw-bar-pill-shell" data-pille={innebygd ? "innebygd" : "fast"}
      data-rom={rom ? "" : undefined} style={rom ? { paddingRight: rom } : undefined}>
      {/* The sheet and its field are in place before the tap ends: iOS raises the keyboard only then. */}
      <button ref={pilleRef} type="button" className={klasse} aria-haspopup="dialog" onClick={() => flushSync(fokuser)}
        aria-label={tekster.mobilPille}>
        <GnistIkon />
        {/* With a short text both are in the markup and CSS picks one (bar.css, under 360px): no script, no flash. */}
        <span className="cw-bar-pill-lang" aria-hidden={kort ? "true" : undefined}>{tekster.mobilPille}</span>
        {kort ? <span className="cw-bar-pill-kort" aria-hidden="true">{kort}</span> : null}
      </button>
      {kapsel ? <Kapsel tilstand={kapsel} tekster={tekster} apne={apneJobb} /> : null}
      <span className="cw-bar-sr" role="status">{melding}</span>
    </div>
  );
}
