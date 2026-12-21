"use client";
// The dashboard AI bar: field, hint line, thread and Stop on desktop; a pill and a near full-height sheet on mobile.
// Driven only by the contract (docs/bar-contract.md): the app's `tolkKommando` and `send`.
import {
  useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref,
} from "react";
import { flushSync } from "react-dom";
import { Ark, Startbrikker, type Startforslag } from "./Ark";
import type { BarJobb } from "./jobber";
import { Hint, Komponist, type Utfall } from "./Komponist";
import { Pille } from "./Pille";
import { STANDARD_TEKSTER, type BarTekster } from "./tekster";
import { Traad, type RenderData } from "./TraadVisning";
import type { BarTraad } from "./traad";
import { useApen, type BarRefs } from "./useApen";
import { useBarSamtale, type BarSamtale } from "./useBarSamtale";
import { mobilSporring, useErHydrert, useErMobil } from "./useErMobil";
import type { Send, TolkKommando, Tolking } from "./types";

/** What the app can do to the bar through `ref`. */
export type AiBarHandle = {
  /** Sets the field's text as typing would: the hint is read again and the last outcome is cleared. */
  settTekst(tekst: string): void;
  /** Adds to what the field holds, after a space (dictated text). Otherwise like `settTekst`. */
  leggTilTekst(tekst: string): void;
  /** What ⌘J does: shows the thread (opens the sheet on mobile) and focuses the field. */
  fokuser(): void;
  /** Shows the thread (opens the sheet on mobile) to read it: the field is not focused, so no keyboard comes up. */
  apne(): void;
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
  /** The app's own control in the field row, before Send: the mic. Class `cw-bar-icon` gives the bar's button look. */
  feltVerktoy?: ReactNode;
  /** The app's own controls in the mobile sheet's head: left of the title, and between the title and ✕. */
  arkVenstre?: ReactNode;
  arkHoyre?: ReactNode;
  /** Chips in the mobile sheet while the thread is empty. A tap fills the field and focuses it; nothing is sent. */
  startforslag?: readonly Startforslag[];
  /**
   * The capsule was tapped for another conversation than the one shown (`BarTraad.id`): the app passes that one as
   * `traad`. The sheet opens in the same tap.
   */
  onVelgSamtale?: (samtaleId: string) => void;
  /**
   * Controlled thread: the app owns it and its storage. Give `onTraadEndret` with it. With `BarTraad.id` it can also
   * report a conversation that is not shown: store by `id`, and keep showing the one the user chose.
   */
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
  /** React 19 ref-as-prop: see `AiBarHandle`. */
  ref?: Ref<AiBarHandle>;
};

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
  const leggTilTekst = (mer: string) => {
    const naa = tekstNaa.current;
    if (mer.trim()) endreTekst(naa && !/\s$/.test(naa) ? `${naa} ${mer.trim()}` : naa + mer.trim());
  };
  return { tekst, endreTekst, leggTilTekst, utfor, hint };
}

/** The bar's own elements, one stable object. */
function useRefs(): BarRefs {
  const rot = useRef<HTMLDivElement>(null);
  const felt = useRef<HTMLTextAreaElement>(null);
  const ark = useRef<HTMLDivElement>(null);
  const pille = useRef<HTMLButtonElement>(null);
  return useRef({ rot, felt, ark, pille }).current;
}

/** The two mobile faces: the pill with its capsule, and the sheet. */
function mobilFlate<K>(props: AiBarProps<K>, d: {
  tekster: BarTekster; refs: BarRefs; samtale: BarSamtale; felt: ReturnType<typeof useFelt>;
  flate: ReturnType<typeof useApen>; traad: ReactNode; komponist: ReactNode;
}) {
  const { tekster, refs, samtale, felt, flate } = d;
  if (!flate.apen) {
    const apneJobb = (jobb: BarJobb) => {
      if (jobb.samtaleId !== undefined && jobb.samtaleId !== samtale.traad.id) props.onVelgSamtale?.(jobb.samtaleId);
      samtale.sett(jobb.samtaleId);
      flate.apne();
    };
    return (
      <Pille pilleRef={refs.pille} innebygd={props.pille === "innebygd"} tekster={tekster} jobber={samtale.jobber}
        fokuser={flate.fokuser} apneJobb={apneJobb} />
    );
  }
  const velg = (tekst: string) => {
    flushSync(() => felt.endreTekst(tekst));
    flate.fokuser();
  };
  const kropp = d.traad ?? (
    <Startbrikker forslag={props.startforslag ?? []} felt={felt.tekst} tittel={tekster.forslag} velg={velg} />
  );
  return (
    <Ark arkRef={refs.ark} tekster={tekster} lukk={flate.lukk} venstre={props.arkVenstre} hoyre={props.arkHoyre}
      kropp={kropp} komponist={d.komponist} />
  );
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
  const bredde = props.mobilBredde ?? 760;
  const mobil = useErMobil(bredde);
  const hydrert = useErHydrert();
  const refs = useRefs();
  const snarveier = props.snarveier ?? true;
  const flate = useApen({ mobil, refs, snarveier, onApenEndret: props.onApenEndret });
  const { apen, apne, fokuser, lukk } = flate;
  const { endreTekst: settTekst, leggTilTekst } = felt;
  useImperativeHandle(props.ref, () => ({ settTekst, leggTilTekst, fokuser, apne, lukk }),
    [settTekst, leggTilTekst, fokuser, apne, lukk]);
  const { sett, jobber, traad: { id, turer } } = samtale;
  useLayoutEffect(() => { if (apen) sett(id); }, [apen, id, jobber, sett]);

  // Stop removes the focused button: the field takes focus so the keyboard stays in the bar.
  const stoppOgFokuser = () => { samtale.stopp(); refs.felt.current?.focus(); };
  const onTast = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (felt.utfor(e.metaKey || e.ctrlKey)) apne();
  };
  const komponist = (
    <Komponist feltRef={refs.felt} tekst={felt.tekst} onTekst={felt.endreTekst} onTast={onTast}
      onSend={() => { if (felt.utfor(false)) apne(); }} onStopp={stoppOgFokuser} strommer={samtale.strommer}
      kontekstChip={props.kontekstChip} verktoy={props.feltVerktoy} visSnarvei={snarveier && !mobil}
      tekster={tekster} hint={felt.hint} />
  );
  const traad = turer.length > 0 ? (
    <Traad key={id} traad={samtale.traad} tekster={tekster} renderData={props.renderData}
      provIgjen={samtale.provIgjen} />
  ) : null;
  return (
    <div ref={refs.rot} className={["cw-bar", props.className].filter(Boolean).join(" ")}
      data-flate={mobil ? "mobil" : "desktop"} data-hydrert={hydrert ? undefined : "false"}>
      {/* The server cannot know the width: a phone hides the desktop bar until React has taken over. */}
      {hydrert ? null : <style>{`@media ${mobilSporring(bredde)}{.cw-bar[data-hydrert]{display:none}}`}</style>}
      {mobil ? mobilFlate(props, { tekster, refs, samtale, felt, flate, traad, komponist })
        : <>{apen ? traad : null}{komponist}</>}
    </div>
  );
}
