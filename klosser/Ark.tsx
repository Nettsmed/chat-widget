"use client";
// Mobile: the thread and the field in a near full-height sheet. Drag down hides it, the keyboard lifts it, and the
// focus stays in it while it is open.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { merkBrukt } from "./fokus";
import { LukkIkon } from "./ikoner";
import type { ArkTekster } from "./tekster";
import { useSynlig } from "./tastatur";
import { useSideLas } from "./useSideLas";
import { useSveip } from "./useSveip";
import { useTrykk } from "./useTrykk";

const FOKUSERBAR = "a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), "
  + "select:not([disabled]), [tabindex]:not([tabindex='-1'])";

/**
 * Shown and not `visibility: hidden`. checkVisibility ignores that unless asked; a browser without it gets a walk up
 * the parents for `display: none` (`content-visibility` only that method knows).
 */
const synlig = (el: Element) => {
  if (getComputedStyle(el).visibility === "hidden") return false;
  if (typeof el.checkVisibility === "function") return el.checkVisibility({ visibilityProperty: true });
  for (let n: Element | null = el; n; n = n.parentElement) if (getComputedStyle(n).display === "none") return false;
  return true;
};

export const fokuserbare = (ark: HTMLElement) =>
  [...ark.querySelectorAll<HTMLElement>(FOKUSERBAR)].filter(synlig);

/** Tab and Shift+Tab go round inside `ark`. Focus the app has moved elsewhere (its own popover) is left alone. */
function holdFokus(e: KeyboardEvent<HTMLElement>, ark: HTMLElement | null) {
  const naa = document.activeElement;
  if (e.key !== "Tab" || !ark?.contains(naa)) return;
  const alle = fokuserbare(ark);
  const [forste, siste] = [alle[0], alle[alle.length - 1]];
  const mal = e.shiftKey && (naa === forste || naa === ark) ? siste : !e.shiftKey && naa === siste ? forste : null;
  if (!mal) return;
  e.preventDefault();
  mal.focus();
}

/** With less than this (px) over the keyboard, a phone on its side, the head gives its place to the field. */
const LAV_PX = 220;

type Props = {
  arkRef: RefObject<HTMLDivElement | null>;
  tekster: ArkTekster;
  lukk: () => void;
  venstre: ReactNode;
  hoyre: ReactNode;
  /** The thread, or the start chips when it is empty. */
  kropp: ReactNode;
  komponist: ReactNode;
  /** The space under the field (a CSS length) while no keyboard is up. Default: the home indicator's. */
  bunn?: string | undefined;
  /** Mark the button under the finger (`data-trykt`). */
  trykk?: boolean;
};

export function Ark({ arkRef, tekster, lukk, venstre, hoyre, kropp, komponist, bunn, trykk = false }: Props) {
  const slorRef = useRef<HTMLDivElement>(null);
  const synlig = useSynlig();
  useSideLas(arkRef);
  useSveip(arkRef, slorRef, lukk);
  useTrykk(arkRef, trykk);
  const plass = synlig ? {
    left: synlig.left, right: "auto", width: synlig.width, bottom: "auto",
    top: `calc(env(safe-area-inset-top) + ${synlig.top + 10}px)`,
    height: `calc(${synlig.height - 10}px - env(safe-area-inset-top))`,
  } : undefined;
  return (
    <>
      <div ref={slorRef} className="cw-bar-scrim" onClick={lukk} aria-hidden="true" />
      <div ref={arkRef} className="cw-bar-sheet" role="dialog" aria-modal="true" aria-label={tekster.arkTittel}
        tabIndex={-1} style={plass} data-tastatur={synlig?.tastatur ? "true" : undefined}
        data-lav={synlig?.tastatur && synlig.height < LAV_PX ? "true" : undefined}
        onFocus={(e) => merkBrukt(e.target)} onKeyDown={(e) => holdFokus(e, arkRef.current)}>
        <div className="cw-bar-grab" aria-hidden="true" />
        <div className="cw-bar-sheet-head">
          {venstre ? <div className="cw-bar-head-slot">{venstre}</div> : null}
          <b>{tekster.arkTittel}</b>
          {hoyre ? <div className="cw-bar-head-slot">{hoyre}</div> : null}
          <button type="button" className="cw-bar-icon" aria-label={tekster.lukk} title={tekster.lukk} onClick={lukk}>
            <LukkIkon />
          </button>
        </div>
        <div className="cw-bar-sheet-body">{kropp}</div>
        <div className="cw-bar-sheet-foot" style={bunn && !synlig?.tastatur ? { paddingBottom: bunn } : undefined}>
          {komponist}
        </div>
      </div>
    </>
  );
}

/** A start suggestion: the text it puts in the field, or that text with a shorter label. */
export type Startforslag = string | { tekst: string; etikett: string };

const tekstI = (f: Startforslag) => (typeof f === "string" ? f : f.tekst);

type ForslagProps = {
  forslag: readonly Startforslag[];
  /** The field's text. The chips step aside for anything the user wrote, so a tap never replaces it. */
  felt: string;
  tittel: string;
  velg: (tekst: string) => void;
  /** They stand in something that scrolls, so they always show. Without it they show whole or not at all. */
  ruller?: boolean;
};

/**
 * Whether the suggestions fit whole in the room the sheet has. They keep their natural height, so this compares it
 * with the body they stand in. A keyboard or a head folded away changes the room; the body tells.
 */
function useFarPlass(rad: RefObject<HTMLDivElement | null>) {
  const [passer, settPasser] = useState(true);
  useLayoutEffect(() => {
    const el = rad.current;
    const kropp = el?.parentElement;
    if (!el || !kropp) return;
    const mal = () => settPasser(el.offsetHeight <= kropp.clientHeight);
    mal();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mal);
    ro.observe(kropp);
    return () => ro.disconnect();
  });
  return passer;
}

/** The chips of an empty thread. A tap fills the field; nothing is sent. */
export function Startbrikker({ forslag, felt, tittel, velg, ruller = false }: ForslagProps) {
  if (forslag.length === 0 || (felt.trim() && !forslag.some((f) => tekstI(f) === felt))) return null;
  return <Startrad forslag={forslag} tittel={tittel} velg={velg} ruller={ruller} />;
}

/** Whole or not at all: a label without its chips, or half of them, says nothing. */
function Startrad({ forslag, tittel, velg, ruller }: Omit<ForslagProps, "felt">) {
  const rad = useRef<HTMLDivElement>(null);
  const passer = useFarPlass(rad) || ruller;
  return (
    <div ref={rad} className="cw-bar-start" role="group" aria-label={tittel}
      data-skjult={passer ? undefined : ""} aria-hidden={passer ? undefined : "true"}>
      <span aria-hidden="true">{tittel}</span>
      <div>
        {forslag.map((f) => (
          <button key={tekstI(f)} type="button" className="cw-bar-chip" onClick={() => velg(tekstI(f))}>
            {typeof f === "string" ? f : f.etikett}
          </button>
        ))}
      </div>
    </div>
  );
}
