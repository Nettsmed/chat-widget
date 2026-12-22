// Stream rules shared by the helpers and the bar: unknown events are dropped, nothing passes the first end event.
import type { BarHendelse, BarSlutt } from "./types";

/** The text of a stream that ended or threw without an end event, when the app gives none. */
export const FEIL_UTEN_SLUTT = "Svaret stoppet før det var ferdig.";

type Post = Record<string, unknown>;

const tekst = (v: unknown): v is string => typeof v === "string";
const valgfri = (v: unknown, sjekk: (x: unknown) => boolean) => v === undefined || sjekk(v);

const FORM: Record<BarHendelse["type"], (h: Post) => boolean> = {
  status: (h) => tekst(h.tekst),
  tekst: (h) => tekst(h.delta),
  erstatt: (h) => tekst(h.tekst),
  data: (h) => tekst(h.navn) && "verdi" in h,
  ferdig: (h) => valgfri(h.id, tekst),
  feil: (h) => tekst(h.melding) && valgfri(h.kanProvesIgjen, (v) => typeof v === "boolean"),
};

/** True when `x` is a `BarHendelse` of a known type with the fields that type needs. */
export function erBarHendelse(x: unknown): x is BarHendelse {
  if (typeof x !== "object" || x === null) return false;
  const h = x as Post;
  return tekst(h.type) && Object.hasOwn(FORM, h.type) && FORM[h.type as BarHendelse["type"]](h);
}

/** True for `ferdig` and `feil`. */
export const erSlutt = (h: BarHendelse): h is BarSlutt => h.type === "ferdig" || h.type === "feil";

/**
 * The stream as the bar reads it: unknown or malformed events are skipped, and the stream stops after the first
 * `ferdig` or `feil`. A stream that ends without either yields nothing more: the caller decides what that means.
 */
export async function* avgrensStrom(kilde: AsyncIterable<unknown> | Iterable<unknown>): AsyncGenerator<BarHendelse> {
  for await (const x of kilde) {
    if (!erBarHendelse(x)) continue;
    yield x;
    if (erSlutt(x)) return;
  }
}
