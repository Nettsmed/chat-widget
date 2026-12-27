// The bar's commands (docs/bar-contract.md § The two functions). Types only. The stream and `send` are the core's.
import type { KontekstElement } from "../kjerne/types";

/** What a run of a command («grep») gave. `angre` undoes it, when the app can. */
export type GrepUtfall =
  | { ok: true; melding?: string; angre?: () => Promise<void> }
  | { ok: false; feil: string };

/** How the app reads the text in the bar. The bar calls `tolkKommando` on every keystroke. */
export type Tolking =
  | { slag: "tom" }
  | { slag: "grep"; beskrivelse: string; kjor: () => Promise<GrepUtfall> }
  /** `mangler`: a command that only lacks its rest («Write the date»): a muted hint, not an error. */
  | { slag: "feil"; feil: string; mangler?: boolean }
  | { slag: "ai"; tekst: string; nestenKommando?: boolean };

/**
 * Supplied by the app. Synchronous and pure: never runs `kjor`, never writes. K is the app's own context.
 * `kontekstListe` is the full list of chips now, a command that applies to rows applies to these. The bar passes it
 * only when the app gave `kontekstListe` to `AiBar`; otherwise the call has two arguments, as before.
 */
export type TolkKommando<K> = (tekst: string, kontekst: K, kontekstListe?: readonly KontekstElement[]) => Tolking;
