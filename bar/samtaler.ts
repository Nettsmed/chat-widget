// Conversations that run in the background (docs/bar-contract.md § Background conversations): a store above the bar, so
// hiding or unmounting the bar never stops a job. Pure, no React.
import { kortTittel } from "./jobber";
import { avgjorTur, likeData, type Foer, type Inn } from "./holdmerke";
import { lagAvbrudd, lesStrom, type Utsendingsid } from "./kjor";
import { STANDARD_TEKSTER } from "./tekster";
import { erAktiv, medTur, nyTur, stoppet, type BarDataDel, type BarTraad, type BarTur } from "./traad";
import type { KontekstElement, Send } from "./types";

export type SamtaleStatus = "kjorer" | "ferdig" | "feil" | "stoppet";

export type Samtale = {
  id: string;
  tittel: string;
  status: SamtaleStatus;
  /** False: it ended while not on screen and has not been shown since. */
  lest: boolean;
  /** Epoch ms of the last question. */
  start: number;
  traad: BarTraad;
};

/** What the app hands back: `traad` is the truth, the rest is read from it when left out (`status` is ignored). */
export type SamtaleInn = Pick<Samtale, "id" | "traad"> & Partial<Omit<Samtale, "id" | "traad">>;

/** `apen`: the mobile sheet is open (it stays open across a remount). */
export type SamtaleOversikt = { samtaler: readonly Samtale[]; valgt: string; apen: boolean };

export type SamtaleVarsel = { samtaleId: string; tittel: string; status: "ferdig" | "feil" };
type Ref = { samtaleId: string; turId: string; jobbId?: string };

export type SamtaleValg = {
  /** Stopp on a job this tab holds no stream for: stop it on the server. With a stream the signal carries it. */
  onStopp?: (r: Ref) => void;
  onApnet?: (samtaleId: string) => void;
  onLest?: (samtaleId: string) => void;
  /** A stream was lost: the turn goes on running and the app polls and hands the answer back (`leggInn`). */
  onMistet?: (r: Ref) => void;
};

export type Sporring<K> = {
  send: Send<K>;
  kontekst: K;
  kontekstListe?: readonly KontekstElement[] | undefined;
  nestenKommando?: boolean | undefined;
  feilUtenSlutt?: string | undefined;
};

export type SamtaleLager = {
  les(): SamtaleOversikt;
  abonner(f: () => void): () => void;
  abonnerVarsel(f: (v: SamtaleVarsel) => void): () => void;
  traad(id: string): BarTraad;
  ny(): string;
  velg(id: string): void;
  apne(id: string): void;
  settApen(apen: boolean): void;
  settSynlig(id: string | null): void;
  sporr<K>(id: string, tekst: string, o: Sporring<K>): boolean;
  provIgjen<K>(id: string, turId: string, o: Sporring<K>): void;
  stopp(id: string): void;
  fjern(id: string): void;
  merkLest(id: string): void;
  leggInn(samtaler: readonly SamtaleInn[]): void;
  avslutt(): void;
};

/** A conversation with no turns is not running. */
const statusAv = (t: BarTraad): SamtaleStatus => {
  const s = t.turer.at(-1)?.tilstand;
  if (s === undefined || s === "ferdig") return "ferdig";
  return s === "feil" || s === "stoppet" ? s : "kjorer";
};

/** Busy: the one answer per conversation has not ended. The bar and the store both ask this, and nothing else. */
export const erOpptatt = (s: Samtale | undefined) => s?.status === "kjorer";

let teller = 0;
function nyId(prefiks: string): string {
  const tilfeldig = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefiks}-${Date.now().toString(36)}-${(teller++).toString(36)}-${tilfeldig}`;
}

const erEndt = (t: BarTur) => t.tilstand === "ferdig" || t.tilstand === "feil" || t.tilstand === "stoppet";

/** The turns of `inn` that have just ended, in any way: active in `foer`, ended in `inn`. */
const nyligSlutt = (foer: BarTraad | undefined, inn: BarTraad) =>
  inn.turer.filter((t) => erEndt(t) && foer?.turer.some((x) => x.id === t.id && erAktiv(x)));

const ref = (samtaleId: string, t: BarTur): Ref =>
  ({ samtaleId, turId: t.id, ...(t.jobbId ? { jobbId: t.jobbId } : {}) });
const derivert = (t: BarTraad) => kortTittel(t.turer[0]?.sporsmal ?? "");

const foerAv = (l: BarTur | undefined): Foer => {
  if (!l) return "ingen";
  if (erAktiv(l)) return "aktiv";
  if (l.tilstand === "stoppet") return "stoppet";
  if (l.ferdigUtenSyn) return "ferdigMedMerke";
  return l.tilstand === "feil" ? "feil" : "ferdigUtenMerke";
};
const innAv = (t: BarTur): Inn => {
  if (erAktiv(t)) return "aktiv";
  return t.tilstand === "stoppet" || t.tilstand === "feil" ? t.tilstand : "ferdig";
};

/** What only we know about a turn (the chips it was sent with, its job, its start) is kept when the copy lacks it. */
function arvet(tur: BarTur, l: BarTur | undefined): BarTur {
  if (!l) return tur;
  return {
    ...tur,
    ...(tur.kontekst === undefined && l.kontekst ? { kontekst: l.kontekst } : {}),
    ...(tur.jobbId === undefined && l.jobbId ? { jobbId: l.jobbId } : {}),
    ...(tur.start === undefined && l.start !== undefined ? { start: l.start } : {}),
  };
}

/** A running copy that has not got as far as ours (no text yet) does not wipe what is on screen. */
function ikkeTomere(t: BarTur, l: BarTur): BarTur {
  return {
    ...t, tekst: t.tekst || l.tekst, data: t.data.length > 0 ? t.data : l.data,
    statuser: t.statuser.length > 0 ? t.statuser : l.statuser,
  };
}

/**
 * Two jobs for one turn: both have an id and the ids differ, or neither has one and the starts differ. With an id on
 * one side only (a question asked here, handed back without the id) it is one job: the clocks are not comparable.
 */
function annenJobb(t: BarTur, l: BarTur): boolean {
  if (t.start === undefined || l.start === undefined) return false;
  if (t.jobbId && l.jobbId) return t.jobbId !== l.jobbId;
  return !t.jobbId && !l.jobbId && t.start !== l.start;
}

/** One incoming turn against ours: `avgjorTur` decides state and mark; a mark on either copy is kept. */
function flettTur(t: BarTur, l: BarTur | undefined, paaSkjerm: boolean, lest: boolean | undefined): BarTur {
  if (l && annenJobb(t, l)) {
    // Two jobs for one turn (a retry): the newest decides, by start and never by the order they come in.
    if ((t.start ?? 0) <= (l.start ?? 0)) return l;
    const ny = avgjorTur("ingen", innAv(t), paaSkjerm, lest, false);
    const nesten = l.nestenKommando === true || t.nestenKommando === true;
    const merke = ny.merke ? { ferdigUtenSyn: true as const } : {};
    return { ...arvet(t, l), ...merke, ...(nesten ? { nestenKommando: true } : {}) };
  }
  const a = avgjorTur(foerAv(l), innAv(t), paaSkjerm, lest, likeData(t.data, l?.data ?? []));
  let tur: BarTur = t;
  if (a.bruk === "lokal" && l) tur = l;
  if (a.bruk === "lokalTilstand" && l) {
    const { feil: _f, kanProvesIgjen: _k, ...rest } = t;
    tur = { ...rest, tilstand: l.tilstand, data: l.data };
  }
  if (a.bruk === "inn" && l && erAktiv(t) && erAktiv(l)) tur = ikkeTomere(t, l);
  tur = arvet(tur, l);
  const nesten = l?.nestenKommando === true || t.nestenKommando === true;
  const merke = a.merke || l?.ferdigUtenSyn === true || t.ferdigUtenSyn === true;
  return { ...tur, ...(merke ? { ferdigUtenSyn: true as const } : {}), ...(nesten ? { nestenKommando: true } : {}) };
}

/** Where a turn that we do not have goes: by start time, else just before the next turn of its copy that we have. */
function plass(turer: readonly BarTur[], t: BarTur, inn: readonly BarTur[]): number {
  if (t.start !== undefined) {
    const i = turer.findIndex((x) => x.start !== undefined && x.start > t.start!);
    return i < 0 ? turer.length : i;
  }
  const neste = inn.slice(inn.indexOf(t) + 1).map((x) => turer.findIndex((y) => y.id === x.id)).find((i) => i >= 0);
  return neste ?? turer.length;
}

/**
 * The incoming thread merged into ours per turn id: a turn it has replaces ours by the rule (`avgjorTur`,
 * bar/holdmerke.ts), a turn it does not mention stays, and a turn we do not have comes in by its start time. Nothing is
 * ever removed here, so the jobs of one conversation can be handed in one by one, in any order.
 */
function sammenslatt(
  inn: BarTraad, eks: BarTraad | undefined, paaSkjerm: boolean, lest: boolean | undefined,
): BarTraad {
  const lokale = new Map((eks?.turer ?? []).map((t) => [t.id, t]));
  const turer = [...(eks?.turer ?? [])];
  for (const t of inn.turer) {
    const flettet = flettTur(t, lokale.get(t.id), paaSkjerm, lest);
    const i = turer.findIndex((x) => x.id === t.id);
    if (i >= 0) turer[i] = flettet;
    else turer.splice(plass(turer, t, inn.turer), 0, flettet);
  }
  return { ...inn, turer };
}

type Kjoring = { turId: string; ctrl: AbortController };
type Effekt = () => void;

/**
 * The unread turns of a conversation after one handed-in entry. `lest: true` reads its turns, `lest: false` leaves its
 * ended turns unread unless we already hold them read (an older poll that repeats what the user has read changes
 * nothing). Each entry only touches its own turns, so the entries of one conversation can come in any order, twice.
 */
function ulestEtter(s: SamtaleInn, eks: Samtale | undefined, foer: ReadonlySet<string> | undefined): Set<string> {
  const ut = new Set(foer);
  for (const t of s.traad.turer) {
    if (!erEndt(t)) continue;
    const l = eks?.traad.turer.find((x) => x.id === t.id);
    if (s.lest === true) ut.delete(t.id);
    else if (s.lest === false && (!l || erAktiv(l) || ut.has(t.id))) ut.add(t.id);
  }
  return ut;
}

/** The tab is visible, or there is no tab to ask. Hidden counts as away. */
const faneSynlig = () => typeof document === "undefined" || document.visibilityState !== "hidden";

/** A turn the user just asked: its own job id and start, which `send` is given and a retry or a stop reports. */
const lokalTur = (id: string, sporsmal: string, nesten: boolean, kontekst?: readonly KontekstElement[]): BarTur =>
  ({ ...nyTur(id, sporsmal, nesten, kontekst), jobbId: nyId("jobb"), start: Date.now() });

export function lagSamtaleLager(valg: SamtaleValg = {}): SamtaleLager {
  let samtaler: readonly Samtale[] = [];
  let valgt = nyId("samtale");
  let apen = false;
  let synlig: string | null = null;
  let slippFane: (() => void) | null = null;
  let oversikt: SamtaleOversikt = { samtaler, valgt, apen };
  const kjorer = new Map<string, Kjoring>();
  /** Per conversation, the ended turns that are not read. `Samtale.lest` is whether this is empty. */
  const ulest = new Map<string, Set<string>>();
  const lyttere = new Set<() => void>();
  const varsler = new Set<(v: SamtaleVarsel) => void>();

  const emit = () => {
    oversikt = { samtaler, valgt, apen };
    for (const f of [...lyttere]) f();
  };
  /** What the app is told (toast, `onLest`) comes after the state is saved and announced, never before. */
  const etterpaa = (effekter: readonly Effekt[]) => { for (const f of effekter) f(); };
  const finn = (id: string) => samtaler.find((s) => s.id === id);
  const sett = (s: Samtale) => {
    samtaler = samtaler.some((x) => x.id === s.id) ? samtaler.map((x) => (x.id === s.id ? s : x)) : [...samtaler, s];
  };
  /** On screen: shown conversation, thread or sheet open in a mounted bar, and the tab is visible. */
  const paaSkjerm = (id: string) => synlig === id && faneSynlig();
  const lestNaa = (id: string) => {
    const s = finn(id);
    if (!s || s.lest) return;
    ulest.delete(id);
    sett({ ...s, lest: true });
    valg.onLest?.(id);
  };
  const folgFane = () => {
    if (slippFane || typeof document === "undefined") return;
    const f = () => { if (synlig !== null && faneSynlig()) { lestNaa(synlig); emit(); } };
    document.addEventListener("visibilitychange", f);
    slippFane = () => { document.removeEventListener("visibilitychange", f); slippFane = null; };
  };

  /**
   * The one place every end passes (done, failed, stopped, aborted, and a copy handed in): an end while the
   * conversation is not on screen marks the turn held; done and failed also say so (toast, not read).
   */
  function medNyhet(id: string, tittel: string, traad: BarTraad, sluttet: readonly BarTur[], lest: boolean) {
    const effekter: Effekt[] = [];
    if (sluttet.length === 0) return { traad, lest, effekter };
    const nyheter = sluttet.filter((t) => t.tilstand !== "stoppet");
    if (paaSkjerm(id)) {
      if (nyheter.length > 0) effekter.push(() => valg.onLest?.(id));
      return { traad, lest, effekter };
    }
    const ider = new Set(sluttet.map((t) => t.id));
    const merk = (t: BarTur): BarTur => (ider.has(t.id) ? { ...t, ferdigUtenSyn: true } : t);
    const merket = { ...traad, turer: traad.turer.map(merk) };
    const sist = nyheter.at(-1);
    if (!sist) return { traad: merket, lest, effekter };
    ulest.set(id, new Set([...(ulest.get(id) ?? []), ...nyheter.map((t) => t.id)]));
    const v: SamtaleVarsel = { samtaleId: id, tittel, status: sist.tilstand === "feil" ? "feil" : "ferdig" };
    effekter.push(() => { for (const f of [...varsler]) f(v); });
    return { traad: merket, lest: false, effekter };
  }

  function endreTraad(id: string, f: (t: BarTraad) => BarTraad) {
    const s = finn(id);
    if (!s) return;
    const ny = f(s.traad);
    if (ny === s.traad) return;
    const r = medNyhet(id, s.tittel, ny, nyligSlutt(s.traad, ny), s.lest);
    sett({ ...s, traad: r.traad, status: statusAv(r.traad), lest: r.lest });
    emit();
    etterpaa(r.effekter);
  }

  async function kjor<K>(id: string, tur: BarTur, o: Sporring<K>, run: Kjoring) {
    const ids: Utsendingsid = { samtaleId: id, turId: tur.id, jobbId: tur.jobbId ?? nyId("jobb") };
    let mistet = false;
    try {
      mistet = await lesStrom({
        send: o.send, kontekst: o.kontekst, feilUtenSlutt: o.feilUtenSlutt ?? STANDARD_TEKSTER.feilUtenSlutt,
        turId: tur.id, tekst: tur.sporsmal, kontekstListe: o.kontekstListe, signal: run.ctrl.signal,
        naa: finn(id)!.traad, ids, beholdVedBrudd: valg.onMistet !== undefined,
        // Once stopped, the run has nothing more to say: the app may have forgotten the conversation.
        oppdater: (f) => { if (kjorer.get(id) === run) endreTraad(id, f); },
      });
    } finally {
      if (kjorer.get(id) === run) {
        kjorer.delete(id);
        if (mistet) valg.onMistet?.(ref(id, tur));
      }
    }
  }

  function start<K>(id: string, tur: BarTur, o: Sporring<K>, lag: (t: BarTraad) => BarTraad) {
    const eks = finn(id);
    const traad = lag(eks?.traad ?? { id, turer: [] });
    const tittel = eks?.tittel ?? kortTittel(tur.sporsmal);
    ulest.delete(id);
    sett({ id, tittel, status: "kjorer", lest: true, start: tur.start ?? Date.now(), traad });
    const run: Kjoring = { turId: tur.id, ctrl: new AbortController() };
    // A run whose answer has ended but whose stream is still closing is not busy: the new one takes its place.
    kjorer.set(id, run);
    emit();
    void kjor(id, tur, o, run);
  }

  /** The bar is showing something: what it shows is now this conversation, and it is read (if the tab is visible). */
  const visning = (id: string) => {
    if (synlig === null) return;
    synlig = id;
    if (faneSynlig()) lestNaa(id);
  };

  /** One handed-in conversation merged into the store (no emit). Returns what the app is told afterwards. */
  function haandterInn(s: SamtaleInn): Effekt[] {
    const eks = finn(s.id);
    const traad = sammenslatt(s.traad, eks?.traad, paaSkjerm(s.id), s.lest);
    // A title the app gave (or we kept from it) stays; one we derived follows the first question of the thread.
    const egen = eks !== undefined && eks.tittel !== derivert(eks.traad);
    const tittel = s.tittel ?? (egen ? eks.tittel : derivert(traad));
    // The badge and the mark are two things: an unknown `lest` is not news (the badge), but it is held (the mark).
    ulest.set(s.id, ulestEtter(s, eks, ulest.get(s.id)));
    // `lest: true` said by the app: nothing to tell, and the turn may act.
    const r = medNyhet(s.id, tittel, traad, s.lest === true ? [] : nyligSlutt(eks?.traad, traad), true);
    if (paaSkjerm(s.id)) ulest.delete(s.id);
    const lest = (ulest.get(s.id)?.size ?? 0) === 0;
    const start = Math.max(s.start ?? 0, eks?.start ?? 0) || Date.now();
    sett({ id: s.id, tittel, traad: r.traad, status: statusAv(r.traad), lest, start });
    return r.effekter;
  }

  return {
    les: () => oversikt,
    abonner(f) { lyttere.add(f); return () => { lyttere.delete(f); }; },
    abonnerVarsel(f) { varsler.add(f); return () => { varsler.delete(f); }; },
    traad: (id) => finn(id)?.traad ?? { id, turer: [] },
    ny() { valgt = nyId("samtale"); visning(valgt); emit(); return valgt; },
    velg(id) { if (valgt !== id) { valgt = id; visning(id); emit(); } },
    apne(id) { valgt = id; apen = true; visning(id); emit(); valg.onApnet?.(id); },
    settApen(a) { if (apen !== a) { apen = a; emit(); } },
    settSynlig(id) {
      synlig = id;
      if (id === null) { slippFane?.(); return; }
      folgFane();
      if (faneSynlig()) lestNaa(id);
      emit();
    },
    sporr(id, tekst, o) {
      if (erOpptatt(finn(id))) return false;
      const tur = lokalTur(nyId("tur"), tekst, o.nestenKommando ?? false, o.kontekstListe);
      start(id, tur, o, (t) => ({ ...t, turer: [...t.turer, tur] }));
      return true;
    },
    provIgjen(id, turId, o) {
      const gammel = finn(id)?.traad.turer.find((t) => t.id === turId);
      if (!gammel || erOpptatt(finn(id))) return;
      // The last turn answers in place. An older one asks again at the end, with the whole history.
      const siste = finn(id)!.traad.turer.at(-1)?.id === turId;
      const nyttId = siste ? turId : nyId("tur");
      const tur = lokalTur(nyttId, gammel.sporsmal, gammel.nestenKommando ?? false, gammel.kontekst);
      start(id, tur, { ...o, kontekstListe: gammel.kontekst ?? o.kontekstListe }, (t) => (
        siste ? medTur(t, turId, () => tur) : { ...t, turer: [...t.turer, tur] }
      ));
    },
    stopp(id) {
      const run = kjorer.get(id);
      const aktiv = finn(id)?.traad.turer.filter(erAktiv).at(-1);
      // A stream that has ended but never closed belongs to an older turn: it carries no Stopp for the active one.
      const strom = run !== undefined && run.turId === aktiv?.id;
      if (run) {
        kjorer.delete(id);
        run.ctrl.abort(lagAvbrudd(strom ? "stopp" : "avmontert"));
      }
      if (!aktiv) return;
      endreTraad(id, (t) => medTur(t, aktiv.id, stoppet));
      if (!strom) valg.onStopp?.(ref(id, aktiv));
    },
    fjern(id) {
      this.stopp(id);
      samtaler = samtaler.filter((s) => s.id !== id);
      ulest.delete(id);
      if (valgt === id) valgt = nyId("samtale");
      emit();
    },
    // Read needs the same thing as the hold mark: a visible tab. A hidden tab reads nothing.
    merkLest(id) { if (finn(id)?.lest === false && faneSynlig()) { lestNaa(id); emit(); } },
    leggInn(inn) {
      const effekter: Effekt[] = [];
      for (const s of inn) {
        if (kjorer.has(s.id) && erOpptatt(finn(s.id))) continue;
        effekter.push(...haandterInn(s));
      }
      emit();
      etterpaa(effekter);
    },
    avslutt() {
      for (const [id, run] of [...kjorer]) {
        kjorer.delete(id);
        run.ctrl.abort(lagAvbrudd("avmontert"));
      }
      slippFane?.();
    },
  };
}

export type JobbStatus = "running" | "done" | "failed" | "stopped";

const TILSTAND = { running: "strommer", done: "ferdig", failed: "feil", stopped: "stoppet" } as const;

/** One conversation from a job on the server: the job states `running | done | failed | stopped`. */
export function jobbTilSamtale(
  j: {
    id: string; tittel?: string; sporsmal: string; turId: string; jobbId?: string; status: JobbStatus; tekst?: string;
    feil?: string; start: number; lest?: boolean; nestenKommando?: boolean; data?: readonly BarDataDel[];
  },
): SamtaleInn {
  const tur: BarTur = {
    id: j.turId, sporsmal: j.sporsmal, statuser: [], tekst: j.tekst ?? "", data: j.data ?? [],
    tilstand: TILSTAND[j.status], start: j.start, ...(j.jobbId ? { jobbId: j.jobbId } : {}),
    ...(j.nestenKommando ? { nestenKommando: true } : {}),
    ...(j.status === "failed" ? { feil: j.feil ?? STANDARD_TEKSTER.feilUtenSlutt, kanProvesIgjen: true } : {}),
  };
  return {
    id: j.id, ...(j.tittel ? { tittel: j.tittel } : {}), start: j.start,
    ...(j.lest === undefined ? {} : { lest: j.lest }),
    traad: { id: j.id, turer: [tur] },
  };
}
