// AI SDK UI message chunks → `BarHendelse`, by shape only. The app parses the bytes with its own `ai` version
// (6 or 7); this file imports nothing from it. Chunk types this does not know are skipped.
import { somIterabel, type Kilde } from "./ndjson";
import type { BarHendelse } from "./types";

export type UiDelerValg = {
  /** Status text for a tool step. Default: the tool name. */
  verktoyStatus?: (verktoy: string) => string;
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

const STOPPET_UTEN_SLUTT = "Svaret stoppet før det var ferdig.";
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

function slutt(t: Tilstand): BarHendelse {
  return t.id === undefined ? { type: "ferdig" } : { type: "ferdig", id: t.id };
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
    return { hendelser: [{ type: "status", tekst: valg.verktoyStatus?.(navn) ?? navn }] };
  } else if (type.startsWith("data-") && type.length > 5) {
    return { hendelser: [{ type: "data", navn: type.slice(5), verdi: del.data }] };
  } else if (type === "error") {
    return { hendelser: [{ type: "feil", melding: str(del.errorText) ?? "Ukjent feil" }], slutt: true };
  } else if (type === "finish") return { hendelser: [slutt(t)], slutt: true };
  else if (type === "abort") return { hendelser: [], slutt: true };
  return { hendelser: [] };
}

/** An error named `AbortError` (what `fetch` and the AI SDK throw on abort) is a quiet stop, not a failure. */
const erAbortError = (e: unknown) =>
  typeof e === "object" && e !== null && (e as { name?: unknown }).name === "AbortError";

/**
 * Maps parsed UI message chunks (`text-start`, `text-delta`, `error`, `finish`, `data-*`, tool steps, `reset-step`, `abort`) to bar
 * events. Ends with exactly one `ferdig` or `feil`, except on abort (`abort` chunk, `signal` aborted before a chunk is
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
    yield { type: "feil", melding: valg.feilTekst?.(e) ?? STOPPET_UTEN_SLUTT, kanProvesIgjen: true };
    return;
  }
  if (valg.signal?.aborted) return;
  yield { type: "feil", melding: STOPPET_UTEN_SLUTT, kanProvesIgjen: true };
}
