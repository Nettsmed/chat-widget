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
type Ref = { samtaleId: string; turId: string };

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

const statusAv = (t: BarTraad): SamtaleStatus => {
  const s = t.turer.at(-1)?.tilstand;
  if (s === "ferdig" || s === "feil" || s === "stoppet") return s;
  return "kjorer";
};

let teller = 0;
function nyId(prefiks: string): string {
  const tilfeldig = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefiks}-${Date.now().toString(36)}-${(teller++).toString(36)}-${tilfeldig}`;
}

const erSlutt = (t: BarTur) => t.tilstand === "ferdig" || t.tilstand === "feil";

/** The turns of `inn` that have just ended on their own: active in `for`, ended in `inn`. */
const nyligSlutt = (foer: BarTraad | undefined, inn: BarTraad) =>
  inn.turer.filter((t) => erSlutt(t) && foer?.turer.some((x) => x.id === t.id && erAktiv(x)));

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

/** One incoming turn against ours: `avgjorTur` decides state and mark; a mark on either copy is kept. */
function flettTur(t: BarTur, l: BarTur | undefined, paaSkjerm: boolean, lest: boolean | undefined): BarTur {
  const a = avgjorTur(foerAv(l), innAv(t), paaSkjerm, lest, likeData(t.data, l?.data ?? []));
  let tur: BarTur = t;
  if (a.bruk === "lokal" && l) tur = l;
  if (a.bruk === "lokalTilstand" && l) {
    const { feil: _f, kanProvesIgjen: _k, ...rest } = t;
    tur = { ...rest, tilstand: l.tilstand, data: l.data };
  }
  const nesten = l?.nestenKommando === true || t.nestenKommando === true;
  const merke = a.merke || l?.ferdigUtenSyn === true || t.ferdigUtenSyn === true;
  return { ...tur, ...(merke ? { ferdigUtenSyn: true as const } : {}), ...(nesten ? { nestenKommando: true } : {}) };
}

/**
 * The incoming thread against ours, turn by turn, and never shorter than ours when it is an older copy. The hold marks
 * survive from either side; the decision for an ended turn is `avgjorTur` (bar/holdmerke.ts).
 */
function sammenslatt(
  inn: BarTraad, eks: BarTraad | undefined, paaSkjerm: boolean, lest: boolean | undefined,
): BarTraad {
  const lokale = new Map((eks?.turer ?? []).map((t) => [t.id, t]));
  let turer = inn.turer.map((t) => flettTur(t, lokale.get(t.id), paaSkjerm, lest));
  if (eks && turer.length < eks.turer.length && turer.every((t) => lokale.has(t.id))) {
    turer = eks.turer.map((l) => turer.find((t) => t.id === l.id) ?? l);
  }
  return { ...inn, turer };
}

type Kjoring = { turId: string; ctrl: AbortController };

export function lagSamtaleLager(valg: SamtaleValg = {}): SamtaleLager {
  let samtaler: readonly Samtale[] = [];
  let valgt = nyId("samtale");
  let apen = false;
  let synlig: string | null = null;
  let oversikt: SamtaleOversikt = { samtaler, valgt, apen };
  const kjorer = new Map<string, Kjoring>();
  const lyttere = new Set<() => void>();
  const varsler = new Set<(v: SamtaleVarsel) => void>();

  const emit = () => {
    oversikt = { samtaler, valgt, apen };
    for (const f of [...lyttere]) f();
  };
  const finn = (id: string) => samtaler.find((s) => s.id === id);
  const sett = (s: Samtale) => {
    samtaler = samtaler.some((x) => x.id === s.id) ? samtaler.map((x) => (x.id === s.id ? s : x)) : [...samtaler, s];
  };
  const lestNaa = (id: string) => {
    const s = finn(id);
    if (!s || s.lest) return;
    sett({ ...s, lest: true });
    valg.onLest?.(id);
  };

  /** Marks the turns that ended off screen, and says so. */
  function medNyhet(id: string, tittel: string, traad: BarTraad, sluttet: readonly BarTur[], lest: boolean) {
    if (sluttet.length === 0) return { traad, lest };
    if (synlig === id) return { traad, lest };
    const ider = new Set(sluttet.map((t) => t.id));
    const sist = sluttet.at(-1)!;
    for (const f of [...varsler]) f({ samtaleId: id, tittel, status: sist.tilstand === "feil" ? "feil" : "ferdig" });
    return {
      traad: { ...traad, turer: traad.turer.map((t) => (ider.has(t.id) ? { ...t, ferdigUtenSyn: true as const } : t)) },
      lest: false,
    };
  }

  function endreTraad(id: string, f: (t: BarTraad) => BarTraad) {
    const s = finn(id);
    if (!s) return;
    const ny = f(s.traad);
    if (ny === s.traad) return;
    const r = medNyhet(id, s.tittel, ny, nyligSlutt(s.traad, ny), s.lest);
    sett({ ...s, traad: r.traad, status: statusAv(r.traad), lest: r.lest });
    emit();
  }

  async function kjor<K>(id: string, tur: BarTur, o: Sporring<K>, run: Kjoring) {
    const ids: Utsendingsid = { samtaleId: id, turId: tur.id, jobbId: nyId("jobb") };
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
        if (mistet) valg.onMistet?.({ samtaleId: id, turId: tur.id });
      }
    }
  }

  function start<K>(id: string, tekst: string, o: Sporring<K>, lag: (t: BarTraad) => [BarTraad, BarTur]) {
    const eks = finn(id);
    const [traad, tur] = lag(eks?.traad ?? { id, turer: [] });
    sett({ id, tittel: eks?.tittel ?? kortTittel(tekst), status: "kjorer", lest: true, start: Date.now(), traad });
    const run: Kjoring = { turId: tur.id, ctrl: new AbortController() };
    kjorer.set(id, run);
    emit();
    void kjor(id, tur, o, run);
  }

  /** The bar is showing something: what it shows is now this conversation, and it is read. */
  const visning = (id: string) => {
    if (synlig === null) return;
    synlig = id;
    lestNaa(id);
  };

  const opptatt = (id: string) => kjorer.has(id) || finn(id)?.status === "kjorer";

  return {
    les: () => oversikt,
    abonner(f) { lyttere.add(f); return () => { lyttere.delete(f); }; },
    abonnerVarsel(f) { varsler.add(f); return () => { varsler.delete(f); }; },
    traad: (id) => finn(id)?.traad ?? { id, turer: [] },
    ny() { valgt = nyId("samtale"); visning(valgt); emit(); return valgt; },
    velg(id) { if (valgt !== id) { valgt = id; visning(id); emit(); } },
    apne(id) { valgt = id; apen = true; visning(id); emit(); valg.onApnet?.(id); },
    settApen(a) { if (apen !== a) { apen = a; emit(); } },
    settSynlig(id) { synlig = id; if (id) { lestNaa(id); emit(); } },
    sporr(id, tekst, o) {
      if (opptatt(id)) return false;
      const tur = nyTur(nyId("tur"), tekst, o.nestenKommando ?? false, o.kontekstListe);
      start(id, tekst, o, (t) => [{ ...t, turer: [...t.turer, tur] }, tur]);
      return true;
    },
    provIgjen(id, turId, o) {
      const gammel = finn(id)?.traad.turer.find((t) => t.id === turId);
      if (!gammel || opptatt(id)) return;
      // The last turn answers in place. An older one asks again at the end, with the whole history.
      const siste = finn(id)!.traad.turer.at(-1)?.id === turId;
      const tur = nyTur(siste ? turId : nyId("tur"), gammel.sporsmal, gammel.nestenKommando ?? false, gammel.kontekst);
      start(id, gammel.sporsmal, { ...o, kontekstListe: gammel.kontekst ?? o.kontekstListe }, (t) => [
        siste ? medTur(t, turId, () => tur) : { ...t, turer: [...t.turer, tur] }, tur,
      ]);
    },
    stopp(id) {
      const run = kjorer.get(id);
      const aktiv = finn(id)?.traad.turer.findLast(erAktiv);
      if (run) {
        kjorer.delete(id);
        run.ctrl.abort(lagAvbrudd("stopp"));
      }
      if (!aktiv) return;
      endreTraad(id, (t) => medTur(t, aktiv.id, stoppet));
      if (!run) valg.onStopp?.({ samtaleId: id, turId: aktiv.id });
    },
    fjern(id) {
      this.stopp(id);
      samtaler = samtaler.filter((s) => s.id !== id);
      emit();
    },
    merkLest(id) { if (finn(id)?.lest === false) { lestNaa(id); emit(); } },
    leggInn(inn) {
      for (const s of inn) {
        if (kjorer.has(s.id)) continue;
        const eks = finn(s.id);
        const traad = sammenslatt(s.traad, eks?.traad, synlig === s.id, s.lest);
        const tittel = s.tittel ?? eks?.tittel ?? kortTittel(traad.turer[0]?.sporsmal ?? "");
        // The badge and the mark are two things: an unknown `lest` is not news (the badge), but it is held (the mark).
        // Read is read: the same ended turn that we hold read does not become unread by a copy.
        const sist = traad.turer.at(-1);
        const forrigeSist = eks?.traad.turer.at(-1);
        const holdtLest = eks?.lest === true && forrigeSist?.id === sist?.id && !erAktiv(forrigeSist!);
        const lest = (s.lest ?? eks?.lest ?? true) || holdtLest;
        // `lest: true` said by the app: nothing to tell, and the turn may act.
        const r = medNyhet(s.id, tittel, traad, s.lest === true ? [] : nyligSlutt(eks?.traad, traad), lest);
        const lestNaaOk = synlig === s.id ? true : r.lest;
        const start = s.start ?? eks?.start ?? Date.now();
        sett({ id: s.id, tittel, traad: r.traad, status: statusAv(r.traad), lest: lestNaaOk, start });
      }
      emit();
    },
    avslutt() {
      for (const [id, run] of [...kjorer]) {
        kjorer.delete(id);
        run.ctrl.abort(lagAvbrudd("avmontert"));
      }
    },
  };
}

export type JobbStatus = "running" | "done" | "failed" | "stopped";

const TILSTAND = { running: "strommer", done: "ferdig", failed: "feil", stopped: "stoppet" } as const;

/** One conversation from a job on the server: the job states `running | done | failed | stopped`. */
export function jobbTilSamtale(
  j: {
    id: string; tittel?: string; sporsmal: string; turId: string; status: JobbStatus; tekst?: string; feil?: string;
    start: number; lest?: boolean; nestenKommando?: boolean; data?: readonly BarDataDel[];
  },
): SamtaleInn {
  const tur: BarTur = {
    id: j.turId, sporsmal: j.sporsmal, statuser: [], tekst: j.tekst ?? "", data: j.data ?? [],
    tilstand: TILSTAND[j.status],
    ...(j.nestenKommando ? { nestenKommando: true } : {}),
    ...(j.status === "failed" ? { feil: j.feil ?? STANDARD_TEKSTER.feilUtenSlutt, kanProvesIgjen: true } : {}),
  };
  return {
    id: j.id, tittel: j.tittel ?? kortTittel(j.sporsmal), start: j.start,
    ...(j.lest === undefined ? {} : { lest: j.lest }),
    traad: { id: j.id, turer: [tur] },
  };
}
