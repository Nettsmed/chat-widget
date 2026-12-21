"use client";
// What the card opens on: the free instruction field and the app's actions, with an optional second level.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { LukkIkon, SendIkon } from "../ikoner";
import type { InlineTekster } from "./tekster";
import { FRI_HANDLING, type InlineHandling, type InlineStart } from "./types";
import { visKortet } from "./usePlassering";

type Props = {
  handlinger: readonly InlineHandling[];
  friInstruks: boolean;
  /** The chip in the field. */
  merke: string;
  tekster: InlineTekster;
  feltRef: RefObject<HTMLInputElement | null>;
  start: (s: InlineStart) => void;
  lukk: () => void;
};

const NESTE = ["ArrowDown", "ArrowRight"];
const FORRIGE = ["ArrowUp", "ArrowLeft"];

/** Arrow keys move between the field and the actions. In the field only ↓ leaves it, so ←/→ keep moving the caret. */
function flyttMedPiler(e: KeyboardEvent<HTMLDivElement>) {
  const iFelt = e.target instanceof HTMLInputElement;
  const steg = NESTE.includes(e.key) ? 1 : FORRIGE.includes(e.key) ? -1 : 0;
  if (!steg || (iFelt && e.key !== "ArrowDown")) return;
  const alle = [...e.currentTarget.querySelectorAll<HTMLElement>("input, [data-valg]")];
  const neste = alle[alle.indexOf(e.target as HTMLElement) + steg];
  e.preventDefault();
  e.stopPropagation();
  neste?.focus();
}

export function Valgliste({ handlinger, friInstruks, merke, tekster, feltRef, start, lukk }: Props) {
  const [tekst, settTekst] = useState("");
  const [under, settUnder] = useState<InlineHandling | null>(null);
  const send = () => {
    const instruks = tekst.trim();
    if (instruks) start({ handling: FRI_HANDLING, instruks });
  };
  // Focus moves with the level, since its button is gone: to «Tilbake», and back to the action it came from.
  const valgRef = useRef<HTMLDivElement>(null);
  const forrige = useRef<InlineHandling | null>(null);
  useLayoutEffect(() => {
    if (under === forrige.current) return;
    const id = under ? "" : forrige.current?.id;
    forrige.current = under;
    const valg = [...(valgRef.current?.querySelectorAll<HTMLElement>("[data-valg]") ?? [])];
    valg.find((v) => v.dataset.valg === id)?.focus({ preventScroll: true });
    visKortet(valgRef.current);
  }, [under]);
  const paaTast = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && under && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.stopPropagation();
      settUnder(null);
    } else flyttMedPiler(e);
  };
  return (
    <div onKeyDown={paaTast}>
      {friInstruks ? (
        <div className="cw-inline-composer">
          <span className="cw-bar-chip">{merke}</span>
          <input ref={feltRef} className="cw-inline-felt" value={tekst} placeholder={tekster.plassholder}
            aria-label={tekster.plassholder} enterKeyHint="send" autoComplete="off"
            onChange={(e) => settTekst(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (!e.repeat) send();
            }} />
          <button type="button" className="cw-inline-ikon" aria-label={tekster.lukk} title={tekster.lukk}
            onClick={lukk}><LukkIkon /></button>
          <button type="button" className="cw-inline-send" aria-label={tekster.send} title={tekster.send}
            disabled={!tekst.trim()} onClick={send}><SendIkon /></button>
        </div>
      ) : null}
      <div ref={valgRef} className="cw-inline-valg" role="group" aria-label={under?.navn ?? tekster.kortTittel}>
        {under ? (
          <>
            <button type="button" className="cw-inline-chip" data-valg=""
              onClick={() => settUnder(null)}>‹ {tekster.tilbake}</button>
            {(under.under ?? []).map((v) => (
              <button key={v.id} type="button" className="cw-inline-chip" data-valg={v.id}
                onClick={() => start({ handling: under.id, valg: v.id })}>{v.navn}</button>
            ))}
          </>
        ) : handlinger.map((h) => (
          <button key={h.id} type="button" className="cw-inline-chip" data-valg={h.id}
            aria-haspopup={h.under ? "true" : undefined}
            onClick={() => (h.under ? settUnder(h) : start({ handling: h.id }))}>
            {h.navn}{h.under ? " ›" : ""}
          </button>
        ))}
        {friInstruks ? null : (
          <button type="button" className="cw-inline-chip" data-valg="" onClick={lukk}>{tekster.lukk}</button>
        )}
      </div>
    </div>
  );
}
