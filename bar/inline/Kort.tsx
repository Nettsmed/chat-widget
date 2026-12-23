"use client";
// The card under the marked text, one view per phase: the list, the answer as it comes, the finished suggestion as
// removed and added text, the error line, and «Stoppet».
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useStaINederst } from "../../klosser/useStaINederst";
import { ordDiff } from "./ordDiff";
import type { InlineTekster } from "./tekster";
import type { InlineEkstra } from "./types";
import { visKortet } from "./usePlassering";
import { useTaster } from "./useTaster";
import { kanGodtas, type InlineOkt, type InlineStyring } from "./useInlineOkt";

type Props<M> = {
  okt: InlineOkt<M>;
  styring: InlineStyring<M>;
  ekstra: readonly InlineEkstra<M>[];
  /** How an answer reads as plain text. For showing only. */
  renTekst: (tekst: string) => string;
  tegnForklaring?: ((tekst: string) => ReactNode) | undefined;
  tekster: InlineTekster;
  visTaster: boolean;
};

const Tast = ({ vis, children }: { vis: boolean; children: ReactNode }) =>
  (vis ? <kbd className="cw-inline-tast" aria-hidden="true">{children}</kbd> : null);

function Statuser({ statuser, aktiv, tenker }: { statuser: readonly string[]; aktiv: boolean; tenker: string }) {
  const linjer = statuser.length || !aktiv ? statuser : [tenker];
  return (
    <ul className="cw-bar-steps" aria-live="polite">
      {linjer.map((s, i) => <li key={i} data-aktiv={aktiv && i === linjer.length - 1 ? "true" : undefined}>{s}</li>)}
    </ul>
  );
}

/** An explanation as the app draws it, or as plain text. A suggestion is always plain: it is compared word by word. */
const tegnet = <M,>({ okt, renTekst, tegnForklaring }: Props<M>): ReactNode =>
  (okt.slag === "forklaring" && tegnForklaring ? tegnForklaring(okt.tekst) : renTekst(okt.tekst));

const erTegnet = <M,>(p: Props<M>) => (p.okt.slag === "forklaring" && p.tegnForklaring ? "" : undefined);

function Skriver<M>(p: Props<M>) {
  const { okt, styring, tekster } = p;
  const ref = useRef<HTMLDivElement>(null);
  useStaINederst(ref, okt.tekst);
  return (
    <>
      <Statuser statuser={okt.statuser} aktiv={!okt.tekst} tenker={tekster.tenker} />
      <div ref={ref} className="cw-inline-tekst" data-strommer="true" data-tegnet={erTegnet(p)} hidden={!okt.tekst}>
        {tegnet(p)}<span className="cw-bar-caret" aria-hidden="true" />
      </div>
      <div className="cw-inline-knapper">
        <button type="button" className="cw-inline-knapp" onClick={styring.stopp}>{tekster.stopp}</button>
      </div>
    </>
  );
}

function Endring({ gammel, ny, navn }: { gammel: string; ny: string; navn: string }) {
  // Same words, other formatting: nothing to strike out, so the new text shows as added.
  const deler = useMemo(() => (gammel === ny ? ordDiff("", ny) : ordDiff(gammel, ny)), [gammel, ny]);
  const blokk = deler.length === 2 && deler.every((d) => d.slag !== "lik");
  return (
    <div className="cw-inline-tekst cw-inline-diff" data-visning={blokk ? "blokk" : "ord"}
      role="group" aria-label={navn} tabIndex={0}>
      {deler.map((d, i) => {
        if (d.slag === "fjernet") return <del key={i}>{d.tekst}</del>;
        return d.slag === "lagt" ? <ins key={i}>{d.tekst}</ins> : <span key={i}>{d.tekst}</span>;
      })}
    </div>
  );
}

/**
 * The line of text an app's action asks for. Enter in the field sends. Esc anywhere in it, on Send too, closes the
 * field and not the card.
 */
function Ekstrafelt({ plassholder, tekster, kjor, lukk }: {
  plassholder: string; tekster: InlineTekster; kjor: (tekst: string) => void; lukk: () => void;
}) {
  const [tekst, settTekst] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const send = () => { if (tekst.trim()) kjor(tekst.trim()); };
  useTaster(ref, (e) => {
    const iFeltet = e.target instanceof HTMLInputElement;
    if (e.isComposing || (e.key !== "Escape" && !(e.key === "Enter" && iFeltet))) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") lukk();
    else if (!e.repeat) send();
  });
  return (
    <div ref={ref} className="cw-inline-composer cw-inline-ekstrafelt">
      <input className="cw-inline-felt" autoFocus value={tekst} placeholder={plassholder}
        aria-label={plassholder} enterKeyHint="send" autoComplete="off" onChange={(e) => settTekst(e.target.value)} />
      <button type="button" className="cw-inline-knapp" disabled={!tekst.trim()} onClick={send}>{tekster.send}</button>
    </div>
  );
}

/** The app's own buttons. One with `felt` asks for a line of text first. */
function Ekstra<M>({ okt, styring, ekstra, tekster }: Pick<Props<M>, "okt" | "styring" | "ekstra" | "tekster">) {
  // The id, not the action: the app may give a new `kjor` while the user types.
  const [apenId, settApenId] = useState<string | null>(null);
  const apen = ekstra.find((e) => e.id === apenId);
  if (apenId !== null && !apen) settApenId(null); // gone: it must not open again by itself and take the focus
  const knappRef = useRef<HTMLButtonElement>(null);
  // The field makes the card taller. It focuses itself, and the browser then shows the field but not the card's foot.
  useLayoutEffect(() => { if (apenId !== null) visKortet(knappRef.current); }, [apenId]);
  return (
    <>
      {ekstra.map((e) => (
        <button key={e.id} type="button" className="cw-inline-knapp" data-ekstra={e.id}
          data-hoved={e.hoved ? "true" : undefined} aria-disabled={okt.opptatt}
          ref={apen?.id === e.id ? knappRef : undefined} aria-expanded={e.felt ? apen?.id === e.id : undefined}
          onClick={() => {
            if (!e.felt) return styring.ekstra(e, "");
            settApenId(apenId === e.id ? null : e.id);
          }}>{e.navn}</button>
      ))}
      {apen?.felt ? (
        <Ekstrafelt key={apen.id} plassholder={apen.felt.plassholder} tekster={tekster}
          kjor={(tekst) => styring.ekstra(apen, tekst)}
          lukk={() => {
            knappRef.current?.focus();
            settApenId(null);
          }} />
      ) : null}
    </>
  );
}

function Ferdig<M>(p: Props<M>) {
  const { okt, styring, renTekst, tekster, visTaster } = p;
  const forklaring = okt.slag === "forklaring";
  const kan = kanGodtas(okt);
  const alle = p.ekstra.filter((e) => e.gjelder === "alle" || (e.gjelder ?? "endring") === okt.slag);
  const hoved = forklaring ? alle.filter((e) => e.hoved) : [];
  const ekstra = alle.filter((e) => !hoved.includes(e));
  // The text can be reached with Tab: it scrolls inside, and must be readable to the end before Godta.
  const innhold = kan
    ? <Endring gammel={renTekst(okt.markering.tekst)} ny={renTekst(okt.tekst)} navn={tekster.forslag} />
    : <div className="cw-inline-tekst" data-tegnet={erTegnet(p)} role="group" aria-label={tekster.forslag} tabIndex={0}>{tegnet(p)}</div>;
  return (
    <>
      {innhold}
      {forklaring && tekster.forbehold ? <p className="cw-inline-forbehold">{tekster.forbehold}</p> : null}
      {forklaring || kan ? null : <div className="cw-bar-stopped">{tekster.ingenEndring}</div>}
      {okt.brukFeil ? <div className="cw-bar-error" role="alert">{okt.brukFeil}</div> : null}
      <div className="cw-inline-knapper">
        {hoved.length ? <Ekstra okt={okt} styring={styring} ekstra={hoved} tekster={tekster} /> : null}
        {kan ? (
          <button type="button" className="cw-inline-knapp" data-hoved="true" aria-disabled={okt.opptatt}
            onClick={styring.godta}>
            {okt.markering.tekst.trim() ? tekster.godta : tekster.settInn} <Tast vis={visTaster}>⏎</Tast>
          </button>
        ) : null}
        <button type="button" className="cw-inline-knapp" data-hoved={forklaring && !hoved.length ? "true" : undefined}
          aria-disabled={okt.opptatt}
          onClick={() => { if (!okt.opptatt) styring.lukk(); }}>
          {forklaring ? tekster.lukk : tekster.forkast} <Tast vis={visTaster}>{forklaring ? "⏎" : "Esc"}</Tast>
        </button>
        <button type="button" className="cw-inline-knapp" aria-disabled={okt.opptatt} onClick={styring.igjen}>
          {tekster.provIgjen}
        </button>
        <Ekstra okt={okt} styring={styring} ekstra={ekstra} tekster={tekster} />
      </div>
    </>
  );
}

function Avbrutt<M>(p: Props<M>) {
  const { okt, styring, tekster } = p;
  // A reader keeps what came. Half a suggestion is of no use, and stays out as before.
  const halvt = okt.slag === "forklaring" && okt.tekst.trim();
  return (
    <>
      {halvt ? <div className="cw-inline-tekst" data-tegnet={erTegnet(p)} role="group" aria-label={tekster.forslag} tabIndex={0}>{tegnet(p)}</div> : null}
      {okt.fase === "feil" ? <div className="cw-bar-error" role="alert">{okt.feil}</div>
        : <div className="cw-bar-stopped" role="status">{tekster.stoppet}</div>}
      <div className="cw-inline-knapper">
        {okt.kanProvesIgjen ? (
          <button type="button" className="cw-inline-knapp" onClick={styring.igjen}>{tekster.provIgjen}</button>
        ) : null}
        <button type="button" className="cw-inline-knapp" onClick={styring.lukk}>{tekster.lukk}</button>
      </div>
    </>
  );
}

type KortProps<M> = Props<M> & { kortRef: RefObject<HTMLDivElement | null>; liste: ReactNode };

export function Kort<M>({ kortRef, liste, ...p }: KortProps<M>) {
  const { okt, styring, tekster } = p;
  /** Esc stops a running answer, else closes. Enter is Godta, or Lukk on an explanation. A held key does nothing. */
  useTaster(kortRef, (e) => {
    const snarvei = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "j";
    if (e.key !== "Escape" && e.key !== "Enter" && !snarvei) return;
    e.stopPropagation(); // also an input method's own Enter and Esc, which are left to do their work
    if (e.defaultPrevented || e.isComposing) return;
    if (e.key !== "Enter") {
      e.preventDefault();
      if (e.repeat || okt.opptatt) return;
      if (okt.fase === "skriver" && !snarvei) styring.stopp();
      else styring.lukk();
    } else {
      if (e.repeat) return e.preventDefault();
      if ((e.target as Element).closest("button, input")) return;
      e.preventDefault();
      if (okt.fase !== "ferdig") return;
      if (okt.slag === "forklaring") styring.lukk();
      else styring.godta();
    }
  });
  return (
    <div ref={kortRef} className="cw-inline-kort" role="dialog" aria-label={tekster.kortTittel} tabIndex={-1}
      data-fase={okt.fase} aria-busy={okt.fase === "skriver" || okt.opptatt}>
      {okt.fase === "liste" ? liste : null}
      {okt.fase === "skriver" ? <Skriver {...p} /> : null}
      {okt.fase === "ferdig" ? <Ferdig {...p} /> : null}
      {okt.fase === "stoppet" || okt.fase === "feil" ? <Avbrutt {...p} /> : null}
    </div>
  );
}
