// The one rule for the hold mark (`BarTur.ferdigUtenSyn`) when a copy of a turn is handed in. Pure. It fails closed: an
// ended turn may act without a press only when this store saw it end while its conversation was on screen, or the app
// said `lest: true` on that hand-in. Everything else is held.

/** The turn as the store holds it before the hand-in. An ended turn without the mark was seen to end on screen. */
export type Foer = "ingen" | "aktiv" | "stoppet" | "ferdigUtenMerke" | "ferdigMedMerke";
/** The incoming copy: running, stopped, or ended (`ferdig` or `feil`). */
export type Inn = "aktiv" | "stoppet" | "ferdig";
/**
 * `bruk`: `inn` takes the incoming copy; `lokal` keeps ours whole (the copy is older); `lokalTilstand` takes its text
 * and keeps our state (a stopped turn stays stopped). `merke`: the turn carries `ferdigUtenSyn`.
 */
export type Avgjort = { bruk: "inn" | "lokal" | "lokalTilstand"; merke: boolean };

export function avgjorTur(foer: Foer, inn: Inn, paaSkjerm: boolean, lest: boolean | undefined): Avgjort {
  if (foer === "ferdigMedMerke") return { bruk: inn === "ferdig" ? "inn" : "lokal", merke: true };
  if (foer === "ferdigUtenMerke") return { bruk: inn === "ferdig" ? "inn" : "lokal", merke: false };
  if (foer === "stoppet") {
    return { bruk: inn === "aktiv" ? "lokal" : inn === "stoppet" ? "inn" : "lokalTilstand", merke: false };
  }
  if (inn !== "ferdig") return { bruk: "inn", merke: false };
  const sett = (foer === "aktiv" && paaSkjerm) || lest === true;
  return { bruk: "inn", merke: !sett };
}
