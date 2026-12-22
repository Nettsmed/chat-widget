// The one rule for the hold mark (`BarTur.ferdigUtenSyn`) when a copy of a turn is handed in. Pure. It fails closed,
// and it asks whether THIS CONTENT was seen, not whether the turn was: an action part may act without a press only if it
// was in the answer this store showed on screen when the turn ended, or the app said `lest: true` on that hand-in.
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

const ENDT: readonly Inn[] = ["feil", "ferdig"];

/**
 * `paaSkjerm`: the conversation is on screen as the copy arrives. `lest`: what the app said (`undefined`: nothing).
 * `likeData`: the copy's `data` parts equal ours by value and in order (when unsure, false).
 */
export function avgjorTur(
  foer: Foer, inn: Inn, paaSkjerm: boolean, lest: boolean | undefined, likeData: boolean,
): Avgjort {
  const endt = ENDT.includes(inn);
  const seesNaa = paaSkjerm || lest === true;
  switch (foer) {
    case "ferdigMedMerke": return { bruk: inn === "ferdig" ? "inn" : "lokal", merke: true };
    case "ferdigUtenMerke":
      return inn === "ferdig" ? { bruk: "inn", merke: !likeData && !seesNaa } : { bruk: "lokal", merke: false };
    case "feil":
      if (inn === "ferdig") return { bruk: "inn", merke: !seesNaa };
      return inn === "feil" ? { bruk: "inn", merke: !likeData && !seesNaa } : { bruk: "lokal", merke: false };
    case "stoppet":
      return { bruk: inn === "aktiv" ? "lokal" : inn === "stoppet" ? "inn" : "lokalTilstand", merke: false };
    case "aktiv": return { bruk: "inn", merke: endt && !seesNaa };
    default: return { bruk: "inn", merke: endt && lest !== true };
  }
}

/** Parts equal by value and in order. A value that cannot be compared (a function, a cycle) is not equal: hold. */
type Deler = readonly { navn: string; verdi: unknown }[];
export function likeData(a: Deler, b: Deler) {
  return a.length === b.length && a.every((d, i) => d.navn === b[i]!.navn && likeVerdi(d.verdi, b[i]!.verdi, 0));
}

function likeVerdi(a: unknown, b: unknown, dybde: number): boolean {
  if (dybde > 20) return false;
  if (typeof a !== typeof b || a === null || b === null) return a === b && typeof a !== "function";
  if (typeof a !== "object") return typeof a !== "function" && Object.is(a, b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [ka, kb] = [Object.keys(a as object), Object.keys(b as object)];
  return ka.length === kb.length
    && ka.every((k) => k in (b as object) && likeVerdi((a as never)[k], (b as never)[k], dybde + 1));
}
