"use client";
// The dashboard AI bar: field, hint line, thread and Stop on desktop; a pill and a near full-height sheet on mobile.
// Driven only by the contract (docs/bar-contract.md): the app's `tolkKommando` and `send`.
import {
  useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent,
  type ReactNode, type Ref,
} from "react";
import { flushSync } from "react-dom";
import { Ark, Startbrikker, type Startforslag } from "../klosser/Ark";
import { SendteBrikker } from "./KontekstBrikker";
import { useBarHistorikk } from "./Historikk";
import type { HistorikkKilde } from "../klosser/historikk/useHistorikk";
import { kapselFor, type BarJobb } from "../kjerne/jobber";
import { Flyt, kortStil, type TraadKort } from "./Flyt";
import { Hint, Komponist, type BarOpptak, type Utfall } from "./Komponist";
import { Pille } from "./Pille";
import { useSamtaleLager } from "./SamtaleLeverandor";
import type { SamtaleLager } from "../kjerne/samtaler";
import { pillerFra, Statuspiller } from "./Statuspiller";
import { Varsel } from "./Varsel";
import { useLagerSamtale } from "../klosser/useLagerSamtale";
import { STANDARD_TEKSTER, type BarTekster } from "./tekster";
import { Traad, type RenderData, type RenderTekst } from "../klosser/TraadVisning";
import type { BarTraad } from "../kjerne/traad";
import { useApen, type BarRefs } from "./useApen";
import type { BarSamtale } from "../klosser/samtale";
import { useBarSamtale } from "./useBarSamtale";
import { mobilSporring, useErHydrert, useErMobil } from "../klosser/useErMobil";
import { useTraadMelding } from "../klosser/useTraadMelding";
import { kopierKontekst } from "./kontekst";
import type { KontekstElement, Send } from "../kjerne/types";
import type { TolkKommando, Tolking } from "./types";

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
  /** Stops the answer of that conversation (`BarTraad.id`), or of the one shown. */
  stopp(samtaleId?: string): void;
  /** The conversation shown (`BarTraad.id`); `undefined` for a thread without an id. */
  samtaleId(): string | undefined;
  /** What the capsule shows now: the state and how many answers it tells about; null when it shows nothing. */
  kapsel(): { tilstand: "jobber" | "ferdig" | "feil"; antall: number } | null;
};

export type AiBarProps<K> = {
  tolkKommando: TolkKommando<K>;
  send: Send<K>;
  /** The app's context, passed to both functions as is. The bar never reads it. */
  kontekst: K;
  /** The app's context chip, drawn inside the field. */
  kontekstChip?: ReactNode;
  /**
   * The app's context chips (a row, a task): one chip per item, each with ✕. The app owns the list: the bar never
   * adds or drops an item. The full list goes to `tolkKommando` (third argument) and to `send` (`kontekstListe`),
   * and the thread shows it above the question. More than fit fold into «+N». Backspace in an empty field asks for
   * the last one to go.
   */
  kontekstListe?: readonly KontekstElement[];
  /** ✕ or Backspace: the app takes the item out of `kontekstListe` (or keeps it). Without it: no ✕. */
  onFjernKontekst?: (id: string) => void;
  /** Draws `data` parts. Without it they are not shown. */
  renderData?: RenderData;
  /**
   * Draws every answer's text instead of the package's own markdown: while it streams, finished, stopped, failed and
   * read from storage, on desktop and in the sheet. For an app with its own rule for links and images in model text.
   */
  renderTekst?: RenderTekst;
  /** The app's own control in the field row, before Send: the mic. Class `cw-bar-icon` gives the bar's button look. */
  feltVerktoy?: ReactNode;
  /** The app's own control first in the field row, before the text («+»). */
  feltStart?: ReactNode;
  /** Send shows only when there is something to send. Stop always shows. Default false. */
  skjulTomSend?: boolean;
  /**
   * While the app records speech: `tekst` (the words so far) stands in the field, and `rad` (the app's own controls) under
   * it. The other tools step aside, the field cannot be typed in, and Enter does nothing here: the app decides when a
   * recording is over. Give the final text with `settTekst`.
   */
  opptak?: BarOpptak | undefined;
  /**
   * The mobile sheet's field as one roomy box with no line over it, and 44px tools. `radius` and `skygge` are CSS values
   * for its corner and shadow, e.g. `var(--radius-float)`; without them the bar's own tokens.
   */
  arkFelt?: { radius?: string; skygge?: string };
  /** What stands in the mobile sheet while the conversation is empty, in place of `startforslag`. */
  arkTom?: ReactNode;
  /** The space under the mobile sheet's field, a CSS length, while no keyboard is up. Default: the home indicator's. */
  arkBunn?: string;
  /** Room (px) at the pill's right end for a control the app lays over it (a mic). */
  pilleRom?: number;
  /** `"livlig"`: buttons in the mobile sheet answer the finger, and the thread on a computer fades in. Default `"rolig"`. */
  bevegelse?: "rolig" | "livlig";
  /**
   * Desktop: the thread is a card that floats over the page, as do the pills, and the bar itself is never taller than its
   * field. `traadKort={{}}` is valid. Not with `visning="side"`, nor on a phone.
   */
  traadKort?: TraadKort;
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
   * The conversation store (docs/bar-contract.md § Background conversations), when it is not given by a
   * `SamtaleLeverandor` above. With it the answers outlive the bar; `traad` and `onTraadEndret` are not used.
   */
  samtaler?: SamtaleLager;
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
  /**
   * Desktop: a button over the thread that opens the conversation on a page of the app's own, for one that has grown
   * long. The app shows the same thread there (`visning="side"`). Without it there is no button.
   */
  onEgenSide?: () => void;
  /**
   * Desktop: false leaves out «Større», and the thread keeps its normal height and scrolls. Default true.
   */
  storreKnapp?: boolean;
  /**
   * `"side"`: the conversation is the page. The thread always shows and takes all the room its parent gives, with the
   * field under it, on every width: no pill, no sheet, nothing to close. The parent is a flex column with a height.
   * It can change while an answer runs. Default `"bar"`.
   */
  visning?: "bar" | "side";
  /**
   * The user's earlier conversations, from where the app keeps them: «Ny samtale» and a list with search, over the field
   * in the bar, in the sheet on a phone, and beside the conversation on a wide page. Without it there is no list.
   */
  historikk?: HistorikkKilde;
  /** `visning="side"`: what stands in place of the thread while the conversation is empty. */
  tom?: ReactNode;
  /** Called when the thread (desktop) or the sheet (mobile) opens or closes. Not on mount. */
  onApenEndret?: (apen: boolean) => void;
  /** Called whenever the field's text changes: typing, `settTekst`, and the clear after a run or send. */
  onTekstEndret?: (tekst: string) => void;
  /** React 19 ref-as-prop: see `AiBarHandle`. */
  ref?: Ref<AiBarHandle>;
};

type Felt<K> = Pick<AiBarProps<K>, "tolkKommando" | "kontekst"> & {
  kontekstListe: readonly KontekstElement[] | undefined;
  samtale: BarSamtale;
  tekster: BarTekster;
  onTekstEndret: ((tekst: string) => void) | undefined;
  opptak: boolean;
  /** The app takes Enter and ⌘⏎ itself while it records. */
  opptakTaster: boolean;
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

const medTillegg = (naa: string, mer: string) => (naa && !/\s$/.test(naa) ? `${naa} ${mer}` : naa + mer);

/** The question that had to wait, by its conversation: another one shown has nothing to wait for. */
function useVenter(id: string | undefined) {
  const [venterI, settVenterI] = useState<{ id: string | undefined } | null>(null);
  const settVenter = (venter: boolean) => settVenterI(venter ? { id } : null);
  return [venterI !== null && venterI.id === id, settVenter] as const;
}

/** The field's text, the hint state, and what Enter and ⌘⏎ do. A command never runs before Enter. */
function useFelt<K>(
  { tolkKommando, kontekst, kontekstListe, samtale, tekster, onTekstEndret, opptak, opptakTaster }: Felt<K>,
) {
  const { tekst, tekstNaa, sett } = useTekst(onTekstEndret);
  const [utfall, settUtfall] = useState<Utfall | null>(null);
  const [venter, settVenter] = useVenter(samtale.traad.id);
  const les = (t: string) => (
    kontekstListe ? tolkKommando(t, kontekst, kopierKontekst(kontekstListe)) : tolkKommando(t, kontekst)
  );
  const lesning: Tolking = les(tekst);
  // Whether a command is running.
  const kjorer = useRef(false);
  // An error from a command is about the chips it ran on: when they change afterwards, it no longer says anything.
  // The key is taken when the error is first rendered: a change the command made itself came in the same render.
  const kontekstNokkel = kontekstListe?.map((k) => k.id).join("\u0001");
  const feilVist = useRef<{ utfall: Utfall; nokkel: string | undefined } | null>(null);
  useEffect(() => {
    if (utfall?.ok !== false) {
      feilVist.current = null;
    } else if (feilVist.current?.utfall !== utfall) {
      feilVist.current = { utfall, nokkel: kontekstNokkel };
    } else if (feilVist.current.nokkel !== kontekstNokkel) {
      settUtfall(null);
    }
  }, [utfall, kontekstNokkel]);

  const endreTekst = (ny: string) => { sett(ny); settUtfall(null); settVenter(false); };
  const sporr = (q: string, nesten: boolean): boolean => {
    // Busy is the conversation's own answer: if it says no, nothing was sent and the field keeps the text.
    if (samtale.strommer || !samtale.sporr(q, nesten, kontekstListe && kopierKontekst(kontekstListe))) {
      settVenter(true);
      return false;
    }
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
    const l = les(tekst);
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
  const hint = (
    <Hint lesning={lesning} utfall={utfall} venter={venter} tekster={tekster} angre={() => void angre()} opptak={opptak}
      utenTaster={opptak && !opptakTaster} />
  );
  const leggTilTekst = (mer: string) => { if (mer.trim()) endreTekst(medTillegg(tekstNaa.current, mer.trim())); };
  return { tekst, endreTekst, leggTilTekst, utfor, hint };
}

/**
 * With a store: what is on screen goes to it (the shown conversation while the thread or sheet is open), the open
 * sheet is kept in it, and an `apne(id)` from the app opens the bar.
 */
function useLagerFlate(lager: SamtaleLager | null, flate: ReturnType<typeof useApen>, id: string | undefined) {
  const { apen, mobil, apne } = flate;
  useEffect(() => {
    if (!lager) return;
    lager.settSynlig(apen && id !== undefined ? id : null);
  }, [lager, apen, id]);
  useEffect(() => () => lager?.settSynlig(null), [lager]);
  useEffect(() => lager?.settApen(mobil && apen), [lager, mobil, apen]);
  const bedt = useSyncExternalStore(lager?.abonner ?? (() => () => {}), () => lager?.les().apen ?? false, () => false);
  const forrige = useRef(bedt);
  useEffect(() => {
    if (bedt && !forrige.current && !apen) apne();
    forrige.current = bedt;
  }, [bedt, apen, apne]);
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
  flate: ReturnType<typeof useApen>; traad: ReactNode; komponist: ReactNode; historikk: ReturnType<typeof useBarHistorikk>;
}) {
  const { tekster, refs, samtale, felt, flate, historikk } = d;
  if (!flate.apen) {
    const apneJobb = (jobb: BarJobb) => {
      if (jobb.samtaleId !== undefined && jobb.samtaleId !== samtale.traad.id) {
        samtale.velg?.(jobb.samtaleId);
        props.onVelgSamtale?.(jobb.samtaleId);
      }
      samtale.sett(jobb.samtaleId);
      flate.apne();
    };
    return (
      <Pille pilleRef={refs.pille} innebygd={props.pille === "innebygd"} rom={props.pilleRom} tekster={tekster}
        jobber={samtale.jobber} fokuser={flate.fokuser} apneJobb={apneJobb} />
    );
  }
  const velg = (tekst: string) => {
    flushSync(() => felt.endreTekst(tekst));
    flate.fokuser();
  };
  // A size container, so what the app draws can give way when a keyboard leaves it little room.
  const tom = props.arkTom
    ? <div className="cw-bar-ark-tom" style={{ containerType: "size" }}>{props.arkTom}</div> : null;
  const kropp = historikk?.iStedet ?? d.traad ?? tom ?? (props.opptak ? null : (
    <Startbrikker forslag={props.startforslag ?? []} felt={felt.tekst} tittel={tekster.forslag} velg={velg} />
  ));
  return (
    <Ark arkRef={refs.ark} tekster={tekster} lukk={flate.lukk} venstre={historikk ? <>{historikk.listeKnapp}{props.arkVenstre}</> : props.arkVenstre}
      hoyre={historikk ? <>{historikk.nyKnapp}{props.arkHoyre}</> : props.arkHoyre}
      kropp={kropp} komponist={d.komponist} bunn={props.arkBunn} trykk={props.bevegelse === "livlig"} />
  );
}

/** The sheet's composer with the app's corner and shadow (`arkFelt`). */
const arkFeltStil = (f: { radius?: string; skygge?: string } | undefined) => (f?.radius || f?.skygge ? {
  ...(f.radius ? { borderRadius: f.radius } : {}), ...(f.skygge ? { boxShadow: f.skygge } : {}),
} : undefined);

/** What the app gets through `ref`. */
function useHandtak(
  ref: Ref<AiBarHandle> | undefined, felt: Pick<ReturnType<typeof useFelt>, "endreTekst" | "leggTilTekst">,
  { fokuser, apne, lukk }: ReturnType<typeof useApen>, samtale: BarSamtale,
) {
  const { endreTekst: settTekst, leggTilTekst } = felt;
  const naa = useRef(samtale);
  naa.current = samtale;
  const { stopp } = samtale;
  useImperativeHandle(ref, () => ({
    settTekst, leggTilTekst, fokuser, apne, lukk, stopp,
    samtaleId: () => naa.current.traad.id,
    kapsel: () => {
      const k = kapselFor(naa.current.jobber);
      return k ? { tilstand: k.jobb.tilstand, antall: k.antall } : null;
    },
  }), [settTekst, leggTilTekst, fokuser, apne, lukk, stopp]);
}

/**
 * Send and Stop replace each other, so the one with the focus goes away: the field takes the focus. After Send on a
 * phone the sheet takes it instead, unless the field has it: no keyboard over the answer.
 */
function knapper(refs: BarRefs, mobil: boolean, utfor: () => boolean, apne: () => void, stopp: () => void) {
  return {
    stoppOgFokuser: () => { stopp(); refs.felt.current?.focus({ preventScroll: mobil }); },
    send: () => {
      if (!utfor()) return;
      apne();
      if (document.activeElement === refs.felt.current) return;
      (mobil ? refs.ark : refs.felt).current?.focus({ preventScroll: mobil });
    },
  };
}

/** Backspace in an empty field asks the app to drop the last chip. Not a held key, a composition or a modifier. */
function fjernSiste(
  e: KeyboardEvent<HTMLTextAreaElement>, tekst: string, liste: readonly KontekstElement[] | undefined,
  onFjern: ((id: string) => void) | undefined,
): boolean {
  const sist = liste?.at(-1);
  if (e.key !== "Backspace" || !sist || !onFjern || tekst !== "" || e.repeat || e.nativeEvent.isComposing) return false;
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return false;
  e.preventDefault();
  onFjern(sist.id);
  return true;
}

export function AiBar<K>(props: AiBarProps<K>) {
  const tekster = { ...STANDARD_TEKSTER, ...props.tekster };
  const fraLeverandor = useSamtaleLager();
  const lager = props.samtaler ?? fraLeverandor;
  const egen = useBarSamtale({
    send: props.send, kontekst: props.kontekst, traad: props.traad, onTraadEndret: props.onTraadEndret,
    kontekstGitt: props.kontekstListe !== undefined, feilUtenSlutt: tekster.feilUtenSlutt,
  });
  const fraLager = useLagerSamtale(lager, {
    send: props.send, kontekst: props.kontekst, feilUtenSlutt: tekster.feilUtenSlutt,
    kontekstGitt: props.kontekstListe !== undefined,
  });
  const samtale = fraLager ?? egen;
  const kontekstListe = props.kontekstListe;
  const felt = useFelt({
    tolkKommando: props.tolkKommando, kontekst: props.kontekst, kontekstListe, samtale, tekster,
    onTekstEndret: props.onTekstEndret, opptak: !!props.opptak, opptakTaster: !!props.opptak?.taster,
  });
  const bredde = props.mobilBredde ?? 760;
  const side = props.visning === "side";
  const smal = useErMobil(bredde) && !side;
  const hydrert = useErHydrert();
  const refs = useRefs();
  const snarveier = props.snarveier ?? true;
  // The store's open sheet at mount: a new layout shows the same sheet. Read once, so it is news only at mount.
  const [startApen] = useState(() => (lager?.les().apen && smal ? true : undefined));
  const bryter = useApen({ smal, refs, snarveier, onApenEndret: props.onApenEndret, startApen, fast: side });
  // On a page the conversation shows whatever the bar was. Closed there, it is closed again when the bar is back.
  const flate = { ...bryter, apen: bryter.apen || side };
  const { mobil, apen, apne } = flate;
  const { sett, stopp, jobber, traad: { id, turer } } = samtale;
  const traadMelding = useTraadMelding(samtale.traad, tekster, lager ? apen : true);
  useHandtak(props.ref, felt, flate, samtale);
  useLagerFlate(lager, flate, id);
  useLayoutEffect(() => { if (apen) sett(id); }, [apen, id, jobber, sett]);

  const { send, stoppOgFokuser } = knapper(refs, mobil, () => felt.utfor(false), apne, stopp);
  const onTast = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // While the app records the field holds half a sentence: it is never sent or run, and no chip goes.
    if (props.opptak) {
      if (e.key === "Enter") e.preventDefault();
      return;
    }
    if (fjernSiste(e, felt.tekst, kontekstListe, props.onFjernKontekst)) return;
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    // A held key repeats. A press that began on a ✕ or a suggestion moved the focus here: it never sends.
    if (e.repeat) return;
    if (felt.utfor(e.metaKey || e.ctrlKey)) apne();
  };
  const historikk = useBarHistorikk({
    kilde: props.historikk, side, mobil, vises: apen || !mobil, samtale, tekster, feltRef: refs.felt,
  });
  const verktoy = historikk && !mobil && historikk.flate !== "fast"
    ? <>{props.feltVerktoy}{historikk.nyKnapp}{historikk.listeKnapp}</> : props.feltVerktoy;
  const [stor, settStor] = useState(false);
  // Desktop: a click in the field brings a hidden conversation back. Focus alone does not: Tab, or Esc putting it back.
  const visIgjen = !mobil && !side && !apen && turer.length > 0 ? apne : undefined;
  // ✕ does what Esc does, and leaves the focus in the field: the button goes away with the thread.
  const lukkTraad = () => {
    flate.lukk();
    refs.felt.current?.focus({ preventScroll: true });
  };
  const hoyde = props.storreKnapp === false ? undefined : { stor, veksle: () => settStor((s) => !s) };
  const komponist = (
    <Komponist boks={historikk?.boks} feltRef={refs.felt} tekst={felt.tekst} onTekst={felt.endreTekst} onTast={onTast}
      onSend={send} onStopp={stoppOgFokuser} strommer={samtale.strommer} onFeltKlikk={visIgjen}
      kontekstChip={props.kontekstChip} kontekstListe={props.kontekstListe} onFjernKontekst={props.onFjernKontekst}
      verktoy={verktoy} start={props.feltStart} opptak={props.opptak} skjulTomSend={props.skjulTomSend}
      stil={mobil ? arkFeltStil(props.arkFelt) : undefined} visSnarvei={snarveier && !mobil}
      tekster={tekster} hint={felt.hint} traadMelding={traadMelding} />
  );
  const kort = mobil || side ? undefined : props.traadKort;
  const [varselOppe, settVarselOppe] = useState(false);
  const traad = turer.length > 0 ? (
    <Traad key={id} traad={samtale.traad} tekster={tekster} renderData={props.renderData}
      renderTekst={props.renderTekst} provIgjen={samtale.provIgjen}
      sendtMed={(liste) => <SendteBrikker liste={liste} tekster={tekster} />}
      skjul={lager && !side ? flate.lukk : undefined}
      {...(mobil || side ? {} : { lukk: lukkTraad, hoyde, egenSide: props.onEgenSide, kort: kort && { ...kort, stil: kortStil(kort) } })}
      varselOppe={mobil && varselOppe} />
  ) : null;
  // The pressed pill or «Åpne» goes away: on the desktop the focus follows into the field.
  // On the phone the sheet takes the focus when it opens; one that is open already must take it back, as the pressed
  // button is gone.
  const visSamtale = (sid: string) => {
    lager?.apne(sid);
    if (!mobil) flate.fokuser();
    else if (apen) refs.ark.current?.focus({ preventScroll: true });
  };
  // What the app shows in a hidden card's place tells about that conversation: no pill and no toast says it again.
  const fortalt = apen || (traad && kort?.skjult) ? id ?? null : null;
  const varsel = lager ? (
    <Varsel lager={lager} tekster={tekster} apen={apen} apne={visSamtale} oppe={settVarselOppe}
      fortalt={apen || mobil ? null : fortalt} />
  ) : null;
  const piller = lager ? (
    <Statuspiller piller={pillerFra(samtale.samtaler ?? [], fortalt)} tekster={tekster}
      apne={visSamtale} />
  ) : null;
  const over = (
    <>{varsel}{historikk?.iStedet ?? (apen ? traad : null)}{kort && traad && !apen ? kort.skjult : null}</>
  );
  return (
    <div ref={refs.rot} className={["cw-bar", props.className].filter(Boolean).join(" ")}
      data-flate={mobil ? "mobil" : "desktop"} data-visning={side ? "side" : undefined}
      data-historikk={historikk?.flate === "fast" ? "fast" : undefined}
      data-hydrert={hydrert ? undefined : "false"} data-ark-felt={props.arkFelt ? "" : undefined}
      data-traad-kort={kort ? "" : undefined}
      data-bevegelse={props.bevegelse === "livlig" ? "livlig" : undefined}
      tabIndex={mobil ? undefined : -1}>
      {/* The server cannot know the width: a phone hides the desktop bar until React has taken over. */}
      {hydrert || side ? null : <style>{`@media ${mobilSporring(bredde)}{.cw-bar[data-hydrert]{display:none}}`}</style>}
      {mobil ? mobilFlate(props, { tekster, refs, samtale, felt, flate, traad, komponist, historikk })
        : <>{historikk?.fast}{kort ? <Flyt kort={kort}>{piller}{over}</Flyt> : over}
          {side && !traad && !historikk?.iStedet ? <div className="cw-bar-tom">{props.tom}</div> : null}{kort ? null : piller}{komponist}</>}
      {mobil ? varsel : null}
    </div>
  );
}
