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

/**
 * One context item the app has chosen (a row, a task): `id` is the app's own key, `label` what the chip says. The bar
 * draws one chip per item and never adds or drops one by itself.
 */
export type KontekstElement = { id: string; label: string };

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

/**
 * Supplied by the app. Synchronous and pure: never runs `kjor`, never writes. K is the app's own context.
 * `kontekstListe` is the full list of chips now, a command that applies to rows applies to these. The bar passes it
 * only when the app gave `kontekstListe` to `AiBar`; otherwise the call has two arguments, as before.
 */
export type TolkKommando<K> = (tekst: string, kontekst: K, kontekstListe?: readonly KontekstElement[]) => Tolking;

/**
 * What the bar sends to the app's `send`. `kontekstListe` is the chips the question was sent with, a copy of the list
 * as it stood at Enter (a retry sends the same). Set whenever the app gave `kontekstListe` to `AiBar` (empty without
 * chips), left out otherwise, so an app that has no chips sees the same message as before.
 */
export type BarUtsending = {
  tekst: string;
  historikk: readonly BarMelding[];
  kontekstListe?: readonly KontekstElement[];
  /**
   * With a conversation store only (docs/bar-contract.md § Background conversations): which conversation the question is
   * for, the message (`BarTur.id`) and the job (one per question). Left out without a store.
   */
  samtaleId?: string;
  turId?: string;
  jobbId?: string;
};

/** Supplied by the app. Must pass `signal` on so the model call stops; on abort it returns without `feil`. */
export type Send<K> = (melding: BarUtsending, kontekst: K, signal: AbortSignal) => AsyncIterable<BarHendelse>;
