// The one rule for the hold mark (`BarTur.ferdigUtenSyn`) when a copy of a turn is handed in. Pure. It fails closed,
// and it asks whether THIS CONTENT was seen, not whether the turn was: an action part may act without a press only
// if it was in the answer this store showed on screen when the turn ended, or the app said `lest: true` on that
// hand-in.
// Everything else is held.

/**
 * The turn as the store holds it before the hand-in. An ended turn without the mark was seen to end on screen, with
 * the parts it has. A failed turn with the mark is `ferdigMedMerke`: a mark is never taken off.
 */
export type Foer = "ingen" | "aktiv" | "stoppet" | "feil" | "ferdigUtenMerke" | "ferdigMedMerke";
/** The incoming copy: running, stopped, failed or finished. */
export type Inn = "aktiv" | "stoppet" | "feil" | "ferdig";
/**
 * `bruk`: `inn` takes the incoming copy; `lokal` keeps ours whole (the copy is older); `lokalTilstand` takes its text
 * and keeps our state and our own `data` parts (a stopped turn stays stopped and no new action comes in). `merke`: the
 * turn carries `ferdigUtenSyn`.
 */
export type Avgjort = { bruk: "inn" | "lokal" | "lokalTilstand"; merke: boolean };

/**
 * `paaSkjerm`: the conversation is on screen as the copy arrives. `lest`: what the app said (`undefined`: nothing).
 * `likeData`: the copy's `data` parts equal ours by value and in order (when unsure, false).
 *
 * `merke` is one expression, apart from `bruk`, and it is turned round: a copy that is not running is HELD unless
 * something below says it may act. A state added later is therefore held by default; only `bruk` needs a case for it.
 */
export function avgjorTur(
  foer: Foer, inn: Inn, paaSkjerm: boolean, lest: boolean | undefined, likeData: boolean,
): Avgjort {
  const bruk = bruker(foer, inn);
  const arket = foer === "feil" || foer === "ferdigUtenMerke" || foer === "stoppet";
  const slippes =
    bruk !== "inn" // a: nothing new comes from the copy
    || lest === true // b: the app said it is read
    || (foer !== "ingen" && paaSkjerm) // c: we had the turn and it is on screen now
    || (arket && likeData); // d: we had it ended or stopped, and its parts are ours
  return { bruk, merke: foer === "ferdigMedMerke" || (inn !== "aktiv" && !slippes) };
}

/** What we take from the copy. */
function bruker(foer: Foer, inn: Inn): Avgjort["bruk"] {
  switch (foer) {
    case "stoppet": return inn === "aktiv" ? "lokal" : "lokalTilstand";
    case "feil": return inn === "feil" || inn === "ferdig" ? "inn" : "lokal";
    case "ferdigUtenMerke":
    case "ferdigMedMerke": return inn === "ferdig" ? "inn" : "lokal";
    default: return "inn";
  }
}

/** Parts equal by value and in order. A value that cannot be compared (a function, a cycle) is not equal: hold. */
type Deler = readonly { navn: string; verdi: unknown }[];
export function likeData(a: Deler, b: Deler) {
  return a.length === b.length && a.every((d, i) => d.navn === b[i]!.navn && likeVerdi(d.verdi, b[i]!.verdi, 0));
}

const erRent = (x: object) => {
  if (Array.isArray(x)) return true;
  const p = Object.getPrototypeOf(x) as unknown;
  return p === Object.prototype || p === null;
};

/** Only arrays and plain objects are compared; a Date, a Map, a class instance or a function is not equal. */
function likeVerdi(a: unknown, b: unknown, dybde: number): boolean {
  if (dybde > 20) return false;
  if (typeof a === "function" || typeof b === "function") return false;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return Object.is(a, b);
  if (Array.isArray(a) !== Array.isArray(b) || !erRent(a) || !erRent(b)) return false;
  const [ka, kb] = [Object.keys(a), Object.keys(b)];
  return ka.length === kb.length
    && ka.every((k) => Object.hasOwn(b, k) && likeVerdi((a as never)[k], (b as never)[k], dybde + 1));
}
