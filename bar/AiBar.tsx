"use client";
// The dashboard AI bar: field, hint line, thread and Stop on desktop; a pill and a near full-height sheet on mobile.
// Driven only by the contract (docs/bar-contract.md): the app's `tolkKommando` and `send`.
import {
  useCallback, useEffect, useImperativeHandle, useRef, useState,
  type KeyboardEvent, type ReactNode, type Ref, type RefObject,
} from "react";
import { GnistIkon, LukkIkon } from "./ikoner";
import { Hint, Komponist, type Utfall } from "./Komponist";
import { STANDARD_TEKSTER, type BarTekster } from "./tekster";
import { Traad, type RenderData } from "./TraadVisning";
import type { BarTraad } from "./traad";
import { useBarSamtale, type BarSamtale } from "./useBarSamtale";
import type { Send, TolkKommando, Tolking } from "./types";

/** What the app can do to the bar through `ref`. */
export type AiBarHandle = {
  /** Sets the field's text as typing would: the hint is read again and the last outcome is cleared. */
  settTekst(tekst: string): void;
  /** What ⌘J does: shows the thread (opens the sheet on mobile) and focuses the field. */
  fokuser(): void;
  /** What Esc does: hides the thread (closes the mobile sheet). Reported through `onApenEndret(false)`. */
  lukk(): void;
};

export type AiBarProps<K> = {
  tolkKommando: TolkKommando<K>;
  send: Send<K>;
  /** The app's context, passed to both functions as is. The bar never reads it. */
  kontekst: K;
  /** The app's context chip, drawn inside the field. */
  kontekstChip?: ReactNode;
  /** Draws `data` parts. Without it they are not shown. */
  renderData?: RenderData;
  /** Controlled thread: the app owns it and its storage. Give `onTraadEndret` with it. */
  traad?: BarTraad;
  onTraadEndret?: (traad: BarTraad) => void;
  /** Texts; any left out keep their Norwegian default. */
  tekster?: Partial<BarTekster>;
  /** Below this width (px) the bar is a pill that opens a sheet. Default 760. */
  mobilBredde?: number;
  className?: string;
  /** False: the bar binds no document keys (neither ⌘J/Ctrl+J nor Esc), so the app can own them. Default true. */
  snarveier?: boolean;
  /** Mobile pill: `"fast"` floats over the page bottom (default); `"innebygd"` sits in normal flow, full width. */
  pille?: "fast" | "innebygd";
  /** Called when the thread (desktop) or the sheet (mobile) opens or closes. Not on mount. */
  onApenEndret?: (apen: boolean) => void;
  /** Called whenever the field's text changes: typing, `settTekst`, and the clear after a run or send. */
  onTekstEndret?: (tekst: string) => void;
  /** React 19 ref-as-prop: `settTekst`, `fokuser` and `lukk`. */
  ref?: Ref<AiBarHandle>;
};

/** True below `bredde` px. False until mounted, so server and first client render agree. */
export function useErMobil(bredde: number): boolean {
  const [mobil, settMobil] = useState(false);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(`(max-width: ${bredde - 0.02}px)`);
    const sett = () => settMobil(mq.matches);
    sett();
    mq.addEventListener("change", sett);
    return () => mq.removeEventListener("change", sett);
  }, [bredde]);
  return mobil;
}

type Felt<K> = Pick<AiBarProps<K>, "tolkKommando" | "kontekst"> & {
  samtale: BarSamtale;
  tekster: BarTekster;
  onTekstEndret: ((tekst: string) => void) | undefined;
};

/**
 * The field's text, its current value for code that runs after an await, and a setter that tells the app
 * (`onTekstEndret`) when the text changes. The latest callback is held in a ref, so the app need not memoize it.
 */
function useTekst(onTekstEndret: ((tekst: string) => void) | undefined) {
  const [tekst, settTekst] = useState("");
  const tekstNaa = useRef(tekst);
  tekstNaa.current = tekst;
  const varsle = useRef(onTekstEndret);
  varsle.current = onTekstEndret;
  const sett = (ny: string) => {
    const endret = ny !== tekstNaa.current;
    tekstNaa.current = ny;
    settTekst(ny);
    if (endret) varsle.current?.(ny);
  };
  return { tekst, tekstNaa, sett };
}

/** The field's text, the hint state, and what Enter and ⌘⏎ do. A command never runs before Enter. */
function useFelt<K>({ tolkKommando, kontekst, samtale, tekster, onTekstEndret }: Felt<K>) {
  const { tekst, tekstNaa, sett } = useTekst(onTekstEndret);
  const [utfall, settUtfall] = useState<Utfall | null>(null);
  const [venter, settVenter] = useState(false);
  const lesning: Tolking = tolkKommando(tekst, kontekst);
  // Whether a command is running.
  const kjorer = useRef(false);

  const endreTekst = (ny: string) => { sett(ny); settUtfall(null); settVenter(false); };
  const sporr = (q: string, nesten: boolean): boolean => {
    if (samtale.strommer) {
      settVenter(true);
      return false;
    }
    samtale.sporr(q, nesten);
    endreTekst("");
    return true;
  };
  /** Runs one command at a time. The field is cleared only if it still holds the text that ran. */
  const kjor = async (l: Extract<Tolking, { slag: "grep" }>, kjort: string) => {
    kjorer.current = true;
    let u: Awaited<ReturnType<typeof l.kjor>>;
    try {
      u = await l.kjor();
    } catch {
      u = { ok: false, feil: tekster.kommandoFeilet };
    } finally {
      kjorer.current = false;
    }
    if (!u.ok) return settUtfall({ ok: false, feil: u.feil });
    if (tekstNaa.current === kjort) endreTekst("");
    settUtfall({ ok: true, melding: u.melding ?? tekster.kjort, angre: u.angre });
  };
  /** Enter: run the reading. `tvunget` (⌘⏎): send whatever the reading says. True when a question went out. */
  const utfor = (tvunget: boolean): boolean => {
    const l = tolkKommando(tekst, kontekst);
    const q = l.slag === "ai" ? l.tekst : tekst.trim();
    if (tvunget) return q ? sporr(q, false) : false;
    if (l.slag === "grep" && !kjorer.current) void kjor(l, tekst);
    return l.slag === "ai" ? sporr(l.tekst, l.nestenKommando ?? false) : false;
  };
  const angre = async () => {
    if (!utfall?.ok || !utfall.angre) return;
    await utfall.angre().then(() => settUtfall({ ok: true, melding: tekster.angret }),
      () => settUtfall({ ok: false, feil: tekster.kommandoFeilet }));
  };
  const hint = <Hint lesning={lesning} utfall={utfall} venter={venter} tekster={tekster} angre={() => void angre()} />;
  return { tekst, endreTekst, utfor, hint };
}

/**
 * Whether the thread (desktop) or the sheet (mobile) shows, and `fokuser` for ⌘J and the pill. The sheet's field
 * exists only after it opens, so focus waits for that render.
 */
function useApen(
  mobil: boolean, feltRef: RefObject<HTMLTextAreaElement | null>, snarveier: boolean,
  onApenEndret: ((apen: boolean) => void) | undefined,
) {
  const [apen, settApen] = useState(true);
  useApenVarsel(apen, mobil, onApenEndret);
  const skalFokusere = useRef(false);
  const fokuser = useCallback(() => {
    skalFokusere.current = true;
    settApen(true);
    feltRef.current?.focus();
  }, [feltRef]);
  const lukk = useCallback(() => settApen(false), []);
  useSnarveier(fokuser, lukk, snarveier);
  useEffect(() => { if (mobil) settApen(false); }, [mobil]);
  useEffect(() => {
    if (apen && skalFokusere.current) feltRef.current?.focus();
    skalFokusere.current = false;
  }, [apen, mobil, feltRef]);
  return { apen, settApen, fokuser, lukk };
}

/**
 * Tells the app (`onApenEndret`) when `apen` changes, never on mount. The mobile switch closes the bar right after
 * mount; that close is not reported while the app has heard nothing yet. The latest callback is held in a ref.
 */
function useApenVarsel(apen: boolean, mobil: boolean, onApenEndret: ((apen: boolean) => void) | undefined) {
  const varsle = useRef(onApenEndret);
  varsle.current = onApenEndret;
  const sist = useRef(apen);
  const varslet = useRef(false);
  useEffect(() => {
    if (sist.current === apen) return;
    sist.current = apen;
    if (!varslet.current && !apen && mobil) return;
    varslet.current = true;
    varsle.current?.(apen);
  }, [apen, mobil]);
}

/** ⌘J / Ctrl+J focuses the bar; Esc hides the thread (or closes the sheet). `aktiv` false binds nothing. */
function useSnarveier(fokuser: () => void, skjul: () => void, aktiv: boolean) {
  const siste = useRef({ fokuser, skjul });
  siste.current = { fokuser, skjul };
  useEffect(() => {
    if (!aktiv) return;
    const tast = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        siste.current.fokuser();
      } else if (e.key === "Escape") siste.current.skjul();
    };
    document.addEventListener("keydown", tast);
    return () => document.removeEventListener("keydown", tast);
  }, [aktiv]);
}

/** The app's handle on the bar (`ref`). */
function useHandtak(ref: Ref<AiBarHandle> | undefined, settTekst: (tekst: string) => void, fokuser: () => void,
  lukk: () => void) {
  useImperativeHandle(ref, () => ({ settTekst, fokuser, lukk }), [settTekst, fokuser, lukk]);
}

export function AiBar<K>(props: AiBarProps<K>) {
  const tekster = { ...STANDARD_TEKSTER, ...props.tekster };
  const samtale = useBarSamtale({
    send: props.send, kontekst: props.kontekst, traad: props.traad, onTraadEndret: props.onTraadEndret,
    feilUtenSlutt: tekster.feilUtenSlutt,
  });
  const felt = useFelt({
    tolkKommando: props.tolkKommando, kontekst: props.kontekst, samtale, tekster, onTekstEndret: props.onTekstEndret,
  });
  const mobil = useErMobil(props.mobilBredde ?? 760);
  const feltRef = useRef<HTMLTextAreaElement>(null);
  const snarveier = props.snarveier ?? true;
  const { apen, settApen, fokuser, lukk } = useApen(mobil, feltRef, snarveier, props.onApenEndret);
  useHandtak(props.ref, felt.endreTekst, fokuser, lukk);
  const harTurer = samtale.traad.turer.length > 0;

  // Stop removes the focused button: the field takes focus so the keyboard stays in the bar.
  const stoppOgFokuser = () => { samtale.stopp(); feltRef.current?.focus(); };
  const onTast = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (felt.utfor(e.metaKey || e.ctrlKey)) settApen(true);
  };
  const komponist = (
    <Komponist feltRef={feltRef} tekst={felt.tekst} onTekst={felt.endreTekst} onTast={onTast}
      onSend={() => { if (felt.utfor(false)) settApen(true); }} onStopp={stoppOgFokuser} strommer={samtale.strommer}
      kontekstChip={props.kontekstChip} visSnarvei={snarveier && !mobil} tekster={tekster} hint={felt.hint} />
  );
  const traad = harTurer ? (
    <Traad traad={samtale.traad} tekster={tekster} renderData={props.renderData} provIgjen={samtale.provIgjen} />
  ) : null;
  const klasse = ["cw-bar", props.className].filter(Boolean).join(" ");
  const pilleKlasse = props.pille === "innebygd" ? "cw-bar-pill cw-bar-pill--innebygd" : "cw-bar-pill";
  if (!mobil) {
    return <div className={klasse} data-flate="desktop">{apen ? traad : null}{komponist}</div>;
  }
  return (
    <div className={klasse} data-flate="mobil">
      {apen ? <Ark tekster={tekster} lukk={() => settApen(false)} traad={traad} komponist={komponist} /> : (
        <button type="button" className={pilleKlasse} aria-haspopup="dialog" onClick={fokuser}>
          <GnistIkon /><span>{tekster.mobilPille}</span>
        </button>
      )}
    </div>
  );
}

type ArkProps = { tekster: BarTekster; lukk: () => void; traad: ReactNode; komponist: ReactNode };

/** Mobile: the same thread and field in a near full-height sheet with a close button. */
function Ark({ tekster, lukk, traad, komponist }: ArkProps) {
  return (
    <>
      <div className="cw-bar-scrim" onClick={lukk} aria-hidden="true" />
      <div className="cw-bar-sheet" role="dialog" aria-modal="true" aria-label={tekster.arkTittel}>
        <div className="cw-bar-sheet-head">
          <b>{tekster.arkTittel}</b>
          <button type="button" className="cw-bar-icon" aria-label={tekster.lukk} title={tekster.lukk} onClick={lukk}>
            <LukkIkon />
          </button>
        </div>
        <div className="cw-bar-sheet-body">{traad}</div>
        <div className="cw-bar-sheet-foot">{komponist}</div>
      </div>
    </>
  );
}
