"use client";
// Mobile, sheet hidden: the pill that opens it, and the status capsule for an answer that runs or has just ended.
import { useEffect, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { FerdigIkon, GnistIkon } from "./ikoner";
import { kapselFor, kortTittel, mmss, type BarJobb, type KapselTilstand } from "./jobber";
import type { BarTekster } from "./tekster";

/** Time since `start`, once a second. */
function Klokke({ start }: { start: number }) {
  const [naa, settNaa] = useState(() => Date.now());
  useEffect(() => {
    settNaa(Date.now());
    const t = setInterval(() => settNaa(Date.now()), 1000);
    return () => clearInterval(t);
  }, [start]);
  return <small className="cw-bar-ref">{mmss(naa - start)}</small>;
}

type KapselProps = { tilstand: KapselTilstand; tekster: BarTekster; apne: (jobb: BarJobb) => void };

function Kapsel({ tilstand: { jobb, antall }, tekster, apne }: KapselProps) {
  const flere = antall > 1;
  const tittel = flere ? `${antall} ${tekster.kapselFlere}` : kortTittel(jobb.sporsmal);
  const ord = { jobber: tekster.kapselJobber, ferdig: tekster.kapselFerdig, feil: tekster.kapselFeil }[jobb.tilstand];
  return (
    <button type="button" className="cw-bar-capsule" data-tilstand={jobb.tilstand} aria-haspopup="dialog"
      aria-label={flere ? tittel : `${ord}: ${tittel}`} onClick={() => apne(jobb)}>
      {jobb.tilstand === "jobber" ? <i className="cw-bar-dot" aria-hidden="true" /> : null}
      {jobb.tilstand === "ferdig" ? <FerdigIkon /> : null}
      {jobb.tilstand === "feil" ? <b aria-hidden="true">!</b> : null}
      {/* The state in one word that always fits; the question stays in the accessible name and in the sheet. */}
      <span>{flere ? tittel : ord}</span>
      {jobb.tilstand === "jobber" ? <Klokke start={jobb.start} /> : null}
    </button>
  );
}

type Props = {
  pilleRef: RefObject<HTMLButtonElement | null>;
  innebygd: boolean;
  tekster: BarTekster;
  jobber: readonly BarJobb[];
  fokuser: () => void;
  apneJobb: (jobb: BarJobb) => void;
};

export function Pille({ pilleRef, innebygd, tekster, jobber, fokuser, apneJobb }: Props) {
  const kapsel = kapselFor(jobber);
  const klasse = innebygd ? "cw-bar-pill cw-bar-pill--innebygd" : "cw-bar-pill";
  return (
    <div className="cw-bar-pill-shell" data-pille={innebygd ? "innebygd" : "fast"}>
      {/* The sheet and its field are in place before the tap ends: iOS raises the keyboard only then. */}
      <button ref={pilleRef} type="button" className={klasse} aria-haspopup="dialog" onClick={() => flushSync(fokuser)}
        aria-label={tekster.mobilPilleKort ? tekster.mobilPille : undefined}>
        <GnistIkon />
        {/* With a short text both are in the markup and CSS picks one (bar.css, under 360px): no script, no flash. */}
        <span className="cw-bar-pill-lang" aria-hidden={tekster.mobilPilleKort ? "true" : undefined}>{tekster.mobilPille}</span>
        {tekster.mobilPilleKort ? <span className="cw-bar-pill-kort" aria-hidden="true">{tekster.mobilPilleKort}</span> : null}
      </button>
      {kapsel ? <Kapsel tilstand={kapsel} tekster={tekster} apne={apneJobb} /> : null}
    </div>
  );
}
