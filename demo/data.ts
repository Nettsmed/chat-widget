// A fake app for the demo: a small command reader (like Utsikt's Superskriv) and a `send` that plays the prototype's
// scenarios. Nothing here is part of the package.
import { GRAF_DEL, lagGrafKilder } from "../kjerne/graf";
import type { BarHendelse, GrepUtfall, KontekstElement, Send, TolkKommando, Tolking } from "../bar";

export type Scenario = "normal" | "treg" | "feil" | "brudd" | "lang" | "kode" | "graf";
export const SCENARIOER: [Scenario, string][] = [
  ["normal", "Normalt"], ["treg", "Tregt verktøy"], ["feil", "Feil før svar"], ["brudd", "Brudd midt i svaret"],
  ["lang", "Langt svar"], ["kode", "Kode og forslag"], ["graf", "Grafer"],
];

export type Oppgave = { id: string; navn: string; status: string; review: string; pri: string };
export type DemoKontekst = {
  oppgave: Oppgave;
  endre: (f: (o: Oppgave) => Oppgave) => void;
  /** The rows of the list, and what a command may do to the ones chosen as chips. */
  rader: readonly Oppgave[];
  endreRader: (ider: readonly string[], f: (o: Oppgave) => Oppgave) => void;
  gjenopprettRader: (rader: readonly Oppgave[]) => void;
};

/** Made-up rows for the list. Some titles are long on purpose: the chips must cope with them. */
export const RADER: Oppgave[] = [
  ["TSK-101", "Oppdater prislisten"], ["TSK-102", "Ring leverandøren om leveransen"],
  ["TSK-103", "Skriv oppsummering av kvartalsmøtet for hele avdelingen"],
  ["TSK-104", "Book rom"], ["TSK-105", "Gå gjennom innkomne henvendelser fra uke 51"],
  ["TSK-106", "Send tilbud"], ["TSK-107", "Rydd i delt mappe"],
  ["TSK-108", "Planlegg årsmøtet, inkludert innkalling, saksliste, lokale og servering for alle som kommer"],
].map(([id, navn]) => ({ id: id!, navn: navn!, status: "Next action", review: "–", pri: "Middels" }));

/** `?lange=N` adds N rows with the long titles an app has (`TSK-2000 · …`): the chips must hold up for each of them. */
const LANGE = Number(new URLSearchParams(typeof location === "undefined" ? "" : location.search).get("lange")) || 0;
RADER.push(...Array.from({ length: LANGE }, (_, i) => ({
  id: `TSK-${2000 + i}`, navn: "Bestill nytt filter til ventilasjonsanlegget", status: "Next action", review: "–",
  pri: "Middels",
})));

const IDAG = new Date(2026, 11, 21);
const DAGER = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const kort = (d: Date) => `${DAGER[d.getDay()]?.slice(0, 3)} ${d.getDate()}.${d.getMonth() + 1}.`;

function dag(ord: string): Date | null {
  if (ord.length < 3) return null;
  const i = DAGER.findIndex((d) => d.startsWith(ord));
  if (i < 0) return null;
  const d = new Date(IDAG);
  d.setDate(d.getDate() + ((i - IDAG.getDay() + 7) % 7 || 7));
  return d;
}

const STATUS: Record<string, string> = { f: "Ferdig", ferdig: "Ferdig", w: "Venter på", venter: "Venter på",
  n: "Next action", next: "Next action", s: "Someday", someday: "Someday" };
const PRI: Record<string, string> = { haster: "Haster", høy: "Høy", middels: "Middels", lav: "Lav" };

type Grep = { deler: string[]; endre: (o: Oppgave) => Oppgave };

/** The words as one command, or a reason it is not one. `null`: not a command at all. */
function grammatikk(ord: string[]): Grep | { feil: string } | null {
  if (ord[0] === "pri") {
    const p = PRI[ord[1] ?? ""];
    return p ? { deler: [`Prioritet ${p}`], endre: (o) => ({ ...o, pri: p }) }
      : { feil: "Prioriteten mangler: haster, høy, middels eller lav." };
  }
  let status: string | undefined, dato: Date | null = null;
  for (const o of ord) {
    if (STATUS[o] && !status) status = STATUS[o];
    else if (dag(o) && !dato) dato = dag(o);
    else return null;
  }
  const review = dato ? kort(dato) : undefined;
  const deler = [...(status ? [status] : []), ...(review ? [`review ${review}`] : [])];
  return { deler, endre: (o) => ({ ...o, ...(status ? { status } : {}), ...(review ? { review } : {}) }) };
}

/** A command applies to the rows chosen as chips when there are any, else to the open task. */
export const tolkKommando: TolkKommando<DemoKontekst> = (tekst, k, valgt): Tolking => {
  const t = tekst.trim();
  if (!t) return { slag: "tom" };
  if (/^(\?|\/|ai\s)/i.test(t)) return { slag: "ai", tekst: t.replace(/^(\?|\/|ai\s)\s*/i, "") };
  const ord = t.toLowerCase().split(/\s+/);
  const g = grammatikk(ord);
  if (g && "feil" in g) return { slag: "feil", feil: g.feil };
  if (!g) return { slag: "ai", tekst: t, nestenKommando: ord.length > 1 && grammatikk(ord.slice(1)) !== null };
  const rader = valgt && valgt.length > 0 ? valgt : null;
  if (rader) return radKommando(g, k, rader);
  return {
    slag: "grep",
    beskrivelse: `${g.deler.join(" · ")} · ${k.oppgave.id}`,
    kjor: async (): Promise<GrepUtfall> => {
      const for_ = k.oppgave;
      k.endre(g.endre);
      return { ok: true, melding: `${k.oppgave.id}: ${g.deler.join(", ")}`, angre: async () => k.endre(() => for_) };
    },
  };
};

/** One run over every chosen row, undone as one. */
function radKommando(g: Grep, k: DemoKontekst, rader: readonly KontekstElement[]): Tolking {
  const ider = rader.map((r) => r.id);
  const n = `${ider.length} valgt`;
  return {
    slag: "grep",
    beskrivelse: `${g.deler.join(" · ")} · ${n}`,
    kjor: async (): Promise<GrepUtfall> => {
      const for_ = k.rader;
      k.endreRader(ider, g.endre);
      return { ok: true, melding: `${n}: ${g.deler.join(", ")}`, angre: async () => k.gjenopprettRader(for_) };
    },
  };
}

const SVAR = "Neste steg er å godkjenne prototypen. Etter det gjenstår bygging i Utsikt og beslutningen om felles "
  + "kode eller felles spec. Oppgaven har **review fredag**, så det rekker du før helgen.";
const LANG = `${SVAR}\n\nDetaljer:\n\n- Bunnbaren, S-baren, ⌘J-chatten og oppgavebaren blir én komponent.\n`
  + "- Svaret dokkes over baren og dytter teksten opp.\n- Kommandoer kjører uten AI når appen leser hele teksten.\n"
  + "- Skrivende svar vises som forslag du godtar med ⏎.\n\nRisiko: lange svar får lite plass på små skjermer. "
  + "Derfor tar arket nesten hele skjermen på mobil, og tråden står i bunnen mens svaret kommer.\n\n"
  + "Test: rull opp mens dette strømmer. Du blir stående, og «Nytt svar» dukker opp nederst.";

/** A command line far wider than any screen: it must wrap, never be cut at the edge. */
const KODE = "Kjør denne:\n\n```sh\nnpm run verify -- --base https://eksempel.no/en/ganske/lang/adresse --bredde 390 "
  + "--bredde 1280 --rapport /tmp/rapport/uke-52.json SLUTT\n```\n\nDa får du en rapport.";

/** Waits `ms`, or rejects with an `AbortError` when the signal aborts (like `fetch`). */
const vent = (ms: number, signal: AbortSignal) => new Promise<void>((ok, nei) => {
  const t = setTimeout(ok, ms);
  signal.addEventListener("abort", () => {
    clearTimeout(t);
    nei(Object.assign(new Error("Aborted"), { name: "AbortError" }));
  }, { once: true });
});

async function* ord(tekst: string, andel: number, signal: AbortSignal): AsyncGenerator<BarHendelse> {
  const biter = tekst.split(/(\s+)/);
  for (const bit of biter.slice(0, Math.floor(biter.length * andel))) {
    await vent(30, signal);
    yield { type: "tekst", delta: bit };
  }
}

/** Made-up answers from an app's own tools, drawn through the package's tool as a model would ask for it. */
function* demoGrafer(): Generator<BarHendelse> {
  const kilder = lagGrafKilder();
  kilder.husk("omsetning", { data: { punkter: [212_400, 226_150, 219_800, null, 268_300, 301_750].map((kr, i) => ({
    dato: `2026-${String(i + 7).padStart(2, "0")}-28`, sumOre: kr === null ? null : kr * 100, fjorOre: (190_000 + i * 9_000) * 100, antall: 14 + i * 2,
  })) } });
  kilder.husk("timer", { rader: [["Fjordheim Bakeri", 4_350], ["Nordlys Regnskap og Rådgivning AS", 2_715], ["Lia Gård", 1_080]]
    .map(([navn, minutter]) => ({ kunde: { navn }, minutter })) });
  const bestillinger = [
    { verktoy: "omsetning", x: "dato", serier: [{ felt: "sumOre", navn: "I år" }], tittel: "Omsetning siste 6 måneder", akseNavn: "Måned", enhet: "ore" },
    { verktoy: "omsetning", x: "dato", serier: [{ felt: "sumOre", navn: "I år" }, { felt: "fjorOre", navn: "I fjor" }], tittel: "I år mot i fjor", akseNavn: "Måned", enhet: "ore", graftype: "soyle" },
    { verktoy: "timer", x: "kunde.navn", serier: [{ felt: "minutter", navn: "Timer" }], tittel: "Timer per kunde", akseNavn: "Kunde", enhet: "minutter", antall: 2 },
  ];
  for (const b of bestillinger) {
    const u = kilder.lag(b);
    if (u.ok) yield { type: "data", navn: GRAF_DEL, verdi: u.graf };
    else yield { type: "feil", melding: u.feil };
  }
}

const forsok = new Map<string, number>();

/** `scenario` returns the scenario in effect now. A retry of the same question always goes through normally. */
export function lagSend(scenario: () => Scenario): Send<DemoKontekst> {
  return async function* (melding, k, signal) {
    const n = (forsok.get(melding.tekst) ?? 0) + 1;
    forsok.set(melding.tekst, n);
    const sc = n > 1 ? "normal" : scenario();
    await vent(400, signal);
    const rader = melding.kontekstListe?.length;
    yield { type: "status", tekst: rader ? `Leser ${rader} rader` : `Leser ${k.oppgave.id}` };
    await vent(sc === "treg" ? 1400 : 500, signal);
    if (sc === "treg") {
      yield { type: "status", tekst: "Søker i tidligere samtaler" };
      await vent(2500, signal);
    }
    if (sc === "feil") {
      yield { type: "feil", melding: "Fikk ikke svar fra modellen (tidsavbrudd).", kanProvesIgjen: true };
      return;
    }
    yield* ord(sc === "lang" ? LANG : sc === "kode" ? KODE : SVAR, sc === "brudd" ? 0.45 : 1, signal);
    if (sc === "brudd") {
      yield { type: "feil", melding: "Forbindelsen brøt midt i svaret. Teksten over er det som kom fram." };
      return;
    }
    if (sc === "kode") yield { type: "data", navn: "forslag", verdi: "Godkjenn" };
    if (sc === "graf") yield* demoGrafer();
    if (sc === "lang") yield { type: "data", navn: "oppgaver", verdi: ["TSK-22683", "TSK-22655", "TSK-22640"] };
    yield { type: "ferdig", id: `svar-${n}` };
  };
}
