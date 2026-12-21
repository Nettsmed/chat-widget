// The bar contract (docs/bar-contract.md). Types only: no runtime, no `ai`, no framework.

/** What a run of a command («grep») gave. `angre` undoes it, when the app can. */
export type GrepUtfall =
  | { ok: true; melding?: string; angre?: () => Promise<void> }
  | { ok: false; feil: string };

/** How the app reads the text in the bar. The bar calls `tolkKommando` on every keystroke. */
export type Tolking =
  | { slag: "tom" }
  | { slag: "grep"; beskrivelse: string; kjor: () => Promise<GrepUtfall> }
  | { slag: "feil"; feil: string }
  | { slag: "ai"; tekst: string; nestenKommando?: boolean };

/** One message in the thread, as the bar passes it back to `send`. */
export type BarMelding = { rolle: "bruker" | "assistent"; tekst: string; id?: string };

/** One event in the answer stream. A stream ends with exactly one `ferdig` or one `feil`. */
export type BarHendelse =
  | { type: "status"; tekst: string }
  | { type: "tekst"; delta: string }
  | { type: "erstatt"; tekst: string }
  | { type: "data"; navn: string; verdi: unknown }
  | { type: "ferdig"; id?: string }
  | { type: "feil"; melding: string; kanProvesIgjen?: boolean };

export type BarHendelseType = BarHendelse["type"];

/** The end events: after one of these the stream is over. */
export type BarSlutt = Extract<BarHendelse, { type: "ferdig" | "feil" }>;

/** Supplied by the app. Synchronous and pure: never runs `kjor`, never writes. K is the app's own context. */
export type TolkKommando<K> = (tekst: string, kontekst: K) => Tolking;

/** What the bar sends to the app's `send`. */
export type BarUtsending = { tekst: string; historikk: readonly BarMelding[] };

/** Supplied by the app. Must pass `signal` on so the model call stops; on abort it returns without `feil`. */
export type Send<K> = (melding: BarUtsending, kontekst: K, signal: AbortSignal) => AsyncIterable<BarHendelse>;
