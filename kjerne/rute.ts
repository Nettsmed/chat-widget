// A ready `send` for a chat route that answers with the AI SDK's UI message stream over SSE, which is what the
// package's own `createChatHandler` does. A format gives it the address and the texts and gets a stream it can draw.
import { nyId } from "./id";
import type { Kilde } from "./ndjson";
import { somIterabel } from "./ndjson";
import type { BarHendelse, BarMelding, BarUtsending, Send } from "./types";
import { fraUiMeldingsDeler, type UiDelerValg } from "./ui-deler";

const SSE_SLUTT = "[DONE]";

/** The JSON payload of one SSE line, or `undefined` for a comment, an empty line, `[DONE]` or something else. */
function fraLinje(linje: string): unknown {
  if (!linje.startsWith("data:")) return undefined;
  const tekst = linje.slice(5).trim();
  if (!tekst || tekst === SSE_SLUTT) return undefined;
  try {
    return JSON.parse(tekst) as unknown;
  } catch {
    return undefined;
  }
}

/** The JSON objects of an SSE body with one object per `data:` line. Lines that are not JSON are skipped. */
export async function* lesSse(kropp: Kilde<Uint8Array>): AsyncGenerator<unknown> {
  const dekoder = new TextDecoder();
  let rest = "";
  for await (const bit of somIterabel(kropp)) {
    rest += dekoder.decode(bit, { stream: true });
    const linjer = rest.split(/\r\n|\n/);
    rest = linjer.pop() ?? "";
    for (const linje of linjer) {
      const del = fraLinje(linje);
      if (del !== undefined) yield del;
    }
  }
  const siste = fraLinje(rest + dekoder.decode());
  if (siste !== undefined) yield siste;
}

export type RuteTekster = {
  /** The visitor asks too often (429). */
  forMange: string;
  /** No answer: the route is down, refuses, has met a cap, or answers with something else than a stream. */
  feil: string;
  /** The answer ended before it was done: a lost connection, a filter, or a model that still had tools to run. */
  brutt: string;
  /** The model stopped at its length limit. */
  avkortet: string;
};

/** What the server takes. The defaults are those of `createChatHandler`. */
export type RuteGrenser = { meldinger: number; tegnPerMelding: number; tegnTotalt: number };
export const STANDARD_GRENSER: RuteGrenser = { meldinger: 30, tegnPerMelding: 4000, tegnTotalt: 16_000 };

export type RuteValg<K> = Pick<UiDelerValg, "verktoyStatus" | "dataStatus"> & {
  url: string;
  tekster: RuteTekster;
  /** One id per chat session, for the log and the token caps. */
  oktId?: () => string;
  /** More fields for the body, e.g. the page the visitor is on. */
  felter?: (melding: BarUtsending, kontekst: K) => Record<string, unknown>;
  headers?: () => Record<string, string>;
  grenser?: Partial<RuteGrenser>;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
};

/** The first `maks` characters, never half an emoji. */
const kutt = (tekst: string, maks: number) => tekst.slice(0, maks).replace(/[\uD800-\uDBFF]$/, "");

/**
 * The newest part of the conversation the server will take, the question last. Without this a long conversation, or one
 * long answer in it, would make the server refuse every later question. It starts with a question, as models want, and
 * a turn without text (tools only, stopped at once) is left out: a provider refuses an empty message.
 */
export function innenfor(historikk: readonly BarMelding[], sporsmal: string, g: RuteGrenser): BarMelding[] {
  let plass = g.tegnTotalt - sporsmal.length;
  const med: BarMelding[] = [];
  for (const m of historikk.filter((x) => x.tekst.trim()).reverse()) {
    const tekst = kutt(m.tekst, g.tegnPerMelding);
    if (med.length >= g.meldinger - 1 || tekst.length > plass) break;
    plass -= tekst.length;
    med.unshift({ ...m, tekst });
  }
  while (med[0]?.rolle === "assistent") med.shift();
  // An id of its own: the server's log is keyed by it.
  return [...med, { rolle: "bruker", tekst: sporsmal, id: nyId("m") }];
}

const somUiMelding = (m: BarMelding, i: number) => ({
  id: m.id ?? `m${i}`,
  role: m.rolle === "bruker" ? "user" : "assistant",
  parts: [{ type: "text", text: m.tekst }],
});

/**
 * `createChatHandler` answers with its one `errorMessage` as if it were an answer when a cap is spent, a check fails or
 * the model wrote nothing, so that a client that only draws text shows something. It marks them: the message id ends in
 * «-error», and the text block is called «empty-answer».
 */
const erServerfeil = (d: Record<string, unknown>) =>
  (d.type === "start" && /-error$/.test(String(d.messageId))) || (d.type === "text-start" && d.id === "empty-answer");

/** The parts up to the first error, which gets the format's own text: the server's is in one language, for its log. */
async function* medEgneFeil(deler: AsyncIterable<unknown>, t: RuteTekster): AsyncGenerator<unknown> {
  let harTekst = false;
  for await (const del of deler) {
    const d = (typeof del === "object" && del !== null ? del : {}) as Record<string, unknown>;
    if (d.type === "error" || erServerfeil(d)) {
      yield { type: "error", errorText: harTekst ? t.brutt : t.feil };
      return;
    }
    harTekst ||= d.type === "text-delta" && String(d.delta ?? "").trim() !== "";
    yield del;
  }
}

const erStrom = (svar: Response) => (svar.headers.get("Content-Type") ?? "").includes("text/event-stream");

/** `send` for a format: asks the route, reads its stream and stops with the signal. Never throws. */
export function sendFraRute<K>(valg: RuteValg<K>): Send<K> {
  const grenser = { ...STANDARD_GRENSER, ...valg.grenser };
  const feil = (melding: string, kanProvesIgjen = true): BarHendelse => ({ type: "feil", melding, kanProvesIgjen });

  return async function* (melding, kontekst, signal) {
    let svar: Response;
    try {
      const meldinger = innenfor(melding.historikk, melding.tekst, grenser).map(somUiMelding);
      svar = await (valg.fetch ?? globalThis.fetch)(valg.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...valg.headers?.() },
        body: JSON.stringify({
          ...valg.felter?.(melding, kontekst), messages: meldinger, ...(valg.oktId ? { sessionId: valg.oktId() } : {}),
        }),
        signal,
        // The page's query can hold a booking code: a request to the site itself would send it as the referrer.
        referrerPolicy: "strict-origin",
      });
    } catch {
      if (!signal.aborted) yield feil(valg.tekster.feil);
      return;
    }
    if (!svar.ok || !svar.body || !erStrom(svar)) {
      // Whatever the server wrote is not for the visitor. Let go of the connection.
      await svar.body?.cancel().catch(() => undefined);
      if (signal.aborted) return;
      // The same question again gets the same refusal: too long, or a shape the server does not take.
      yield feil(svar.status === 429 ? valg.tekster.forMange : valg.tekster.feil, svar.status !== 400 && svar.status !== 413);
      return;
    }
    const { avkortet, brutt } = valg.tekster;
    let tomt = true;
    for await (const h of fraUiMeldingsDeler(medEgneFeil(lesSse(svar.body), valg.tekster), {
      signal, brutt,
      // A tool's name is the developer's word: it shows only when the format has given it a text.
      verktoyStatus: valg.verktoyStatus ?? (() => undefined),
      ...(valg.dataStatus ? { dataStatus: valg.dataStatus } : {}),
      avkortet,
    })) {
      if (h.type === "data" || (h.type === "tekst" && h.delta.trim())) tomt = false;
      // Done, and nothing to show for it: the visitor would see an empty space.
      yield h.type === "ferdig" && tomt ? feil(valg.tekster.feil) : h;
    }
  };
}
