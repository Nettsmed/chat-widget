// AI SDK UI message chunks → `BarHendelse`, by shape only. The app parses the bytes with its own `ai` version
// (6 or 7); this file imports nothing from it. Chunk types this does not know are skipped.
import { somIterabel, type Kilde } from "./ndjson";
import { FEIL_UTEN_SLUTT } from "./strom";
import type { BarHendelse } from "./types";

export type UiDelerValg = {
  /** Status text for a tool step, or `undefined` for none. Default: the tool name. */
  verktoyStatus?: (verktoy: string) => string | undefined;
  /** A `data-*` part that only says what is going on: its text is a status line, and no `data` event is given. */
  dataStatus?: (navn: string, verdi: unknown) => string | undefined;
  /**
   * The model stopped at its length limit. With this text no cut answer passes for a whole one: that one ends in `feil`
   * with it, and one that ended for any other reason than being done (a filter, a lost model, tools still to run) in
   * `feil` with `brutt`. Without it they all end in `ferdig`.
   */
  avkortet?: string;
  /** Text for the `feil` of a source that ends or throws without a finish. Default: a generic Norwegian text. */
  brutt?: string;
  /** The same signal the app passed to its model call. Aborted: the stream returns without `feil`. */
  signal?: AbortSignal;
  /**
   * Text for the `feil` event when the source throws. Default: a generic text; the thrown message is never shown,
   * since it can carry provider or internal detail.
   */
  feilTekst?: (e: unknown) => string;
};

/** `nyBlokk`: a text block has begun and none of its text has come. */
type Tilstand = { id?: string; tekst: string; stegStart: number; nyBlokk: boolean };
type Svar = { hendelser: BarHendelse[]; slutt?: boolean };

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

function slutt(t: Tilstand): BarHendelse {
  return t.id === undefined ? { type: "ferdig" } : { type: "ferdig", id: t.id };
}

/** Reasons that mean the answer is whole. A route that gives none (an older `ai`) is taken at its word. */
const erHel = (grunn: unknown) => grunn === undefined || grunn === "stop";

function avslutning(del: Record<string, unknown>, t: Tilstand, { avkortet, brutt }: UiDelerValg): BarHendelse {
  if (avkortet === undefined || erHel(del.finishReason)) return slutt(t);
  if (del.finishReason === "length") return { type: "feil", melding: avkortet, kanProvesIgjen: false };
  return { type: "feil", melding: brutt ?? FEIL_UTEN_SLUTT, kanProvesIgjen: true };
}

/** What a new text block needs before it to be a paragraph of its own: text before a tool, and text after it. */
function skille(t: Tilstand): string {
  if (!t.nyBlokk || !t.tekst || t.tekst.endsWith("\n\n")) return "";
  return t.tekst.endsWith("\n") ? "\n" : "\n\n";
}

/** One chunk. Mutates the state (message id, text so far, where the current step began, a new block). */
function steg(del: Record<string, unknown>, t: Tilstand, valg: UiDelerValg): Svar {
  const type = str(del.type) ?? "";
  if (type === "start") {
    const id = str(del.messageId);
    if (id !== undefined) t.id = id;
  } else if (type === "start-step") t.stegStart = t.tekst.length;
  else if (type === "text-start") t.nyBlokk = true;
  else if (type === "text-delta") {
    const bit = str(del.delta);
    if (bit === undefined) return { hendelser: [] };
    const delta = bit ? skille(t) + bit : bit;
    if (bit) t.nyBlokk = false;
    t.tekst += delta;
    return { hendelser: [{ type: "tekst", delta }] };
  } else if (type === "reset-step") {
    t.tekst = t.tekst.slice(0, t.stegStart);
    return { hendelser: [{ type: "erstatt", tekst: t.tekst }] };
  } else if (type === "tool-input-start") {
    const navn = str(del.toolName) ?? "verktøy";
    const tekst = valg.verktoyStatus ? valg.verktoyStatus(navn) : navn;
    return { hendelser: tekst === undefined ? [] : [{ type: "status", tekst }] };
  } else if (type.startsWith("data-") && type.length > 5) {
    const navn = type.slice(5);
    const status = valg.dataStatus?.(navn, del.data);
    if (status !== undefined) return { hendelser: [{ type: "status", tekst: status }] };
    return { hendelser: [{ type: "data", navn, verdi: del.data }] };
  } else if (type === "error") {
    return { hendelser: [{ type: "feil", melding: str(del.errorText) ?? "Ukjent feil" }], slutt: true };
  } else if (type === "finish") return { hendelser: [avslutning(del, t, valg)], slutt: true };
  else if (type === "abort") return { hendelser: [], slutt: true };
  return { hendelser: [] };
}

/** An error named `AbortError` (what `fetch` and the AI SDK throw on abort) is a quiet stop, not a failure. */
const erAbortError = (e: unknown) =>
  typeof e === "object" && e !== null && (e as { name?: unknown }).name === "AbortError";

/**
 * Maps parsed UI message chunks (`text-start`, `text-delta`, `error`, `finish`, `data-*`, tool steps, `reset-step`,
 * `abort`) to bar events. Ends with exactly one `ferdig` or `feil`, except on abort (`abort` chunk, `signal` aborted before a chunk is
 * mapped, or a thrown `AbortError`), which ends silently.
 * A source that ends or throws without a finish gives `feil` with `kanProvesIgjen: true`; on a throw the text comes
 * from `feilTekst` (default generic, never the error's own message).
 */
export async function* fraUiMeldingsDeler(deler: Kilde<unknown>, valg: UiDelerValg = {}): AsyncGenerator<BarHendelse> {
  const t: Tilstand = { tekst: "", stegStart: 0, nyBlokk: false };
  try {
    for await (const del of somIterabel(deler)) {
      if (valg.signal?.aborted) return;
      if (typeof del !== "object" || del === null) continue;
      const svar = steg(del as Record<string, unknown>, t, valg);
      yield* svar.hendelser;
      if (svar.slutt) return;
    }
  } catch (e) {
    if (valg.signal?.aborted || erAbortError(e)) return;
    yield { type: "feil", melding: valg.feilTekst?.(e) ?? valg.brutt ?? FEIL_UTEN_SLUTT, kanProvesIgjen: true };
    return;
  }
  if (valg.signal?.aborted) return;
  yield { type: "feil", melding: valg.brutt ?? FEIL_UTEN_SLUTT, kanProvesIgjen: true };
}
