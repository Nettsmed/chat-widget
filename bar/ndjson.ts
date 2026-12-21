// NDJSON wire format for `BarHendelse`: one JSON object per line, UTF-8. For apps that send the stream over HTTP.
import { avgrensStrom } from "./strom";
import type { BarHendelse } from "./types";

export type Kilde<T> = AsyncIterable<T> | Iterable<T> | ReadableStream<T>;

/** Any byte or text source as an async iterable; a `ReadableStream` is read with a reader and released after. */
export async function* somIterabel<T>(kilde: Kilde<T>): AsyncGenerator<T> {
  if (!(typeof ReadableStream !== "undefined" && kilde instanceof ReadableStream)) {
    yield* kilde as AsyncIterable<T> | Iterable<T>;
    return;
  }
  const leser = kilde.getReader();
  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) return;
      yield value;
    }
  } finally {
    await leser.cancel().catch(() => undefined);
    leser.releaseLock();
  }
}

/** The events as an NDJSON byte stream. Unknown events are dropped and nothing is written after the end event. */
export function tilNdjson(hendelser: Kilde<BarHendelse>): ReadableStream<Uint8Array> {
  const koder = new TextEncoder();
  const it = avgrensStrom(somIterabel(hendelser));
  return new ReadableStream<Uint8Array>({
    async pull(kontroll) {
      const { done, value } = await it.next();
      if (done) kontroll.close();
      else kontroll.enqueue(koder.encode(`${JSON.stringify(value)}\n`));
    },
    async cancel() {
      await it.return(undefined);
    },
  });
}

async function* linjer(kilde: Kilde<Uint8Array | string>): AsyncGenerator<string> {
  const dekoder = new TextDecoder();
  let rest = "";
  for await (const bit of somIterabel(kilde)) {
    rest += typeof bit === "string" ? bit : dekoder.decode(bit, { stream: true });
    const deler = rest.split("\n");
    rest = deler.pop() ?? "";
    yield* deler;
  }
  rest += dekoder.decode();
  if (rest) yield rest;
}

async function* tolkLinjer(kilde: Kilde<Uint8Array | string>): AsyncGenerator<unknown> {
  for await (const linje of linjer(kilde)) {
    if (!linje.trim()) continue;
    try {
      yield JSON.parse(linje) as unknown;
    } catch {
      // A line that is not JSON is an unknown event: skipped, like an unknown `type`.
    }
  }
}

/** Events read from an NDJSON stream (bytes or text). Unknown lines are skipped; reading stops at the end event. */
export function fraNdjson(strom: Kilde<Uint8Array | string>): AsyncGenerator<BarHendelse> {
  return avgrensStrom(tolkLinjer(strom));
}
