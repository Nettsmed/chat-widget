// The one rule that decides whether an ended turn may act without a press (docs/bar-contract.md § Background
// conversations, «The hold marks»). It fails closed and asks whether THIS CONTENT was seen: an action part may act only
// if it was in the answer this store showed on screen when the turn ended, or the app said `lest: true` on that
// hand-in. A table over every case.
import { describe, expect, it } from "vitest";
import { avgjorTur, type Foer, type Inn } from "../bar/holdmerke";

const FOER: Foer[] = ["ingen", "aktiv", "stoppet", "feil", "ferdigUtenMerke", "ferdigMedMerke"];
const INN: Inn[] = ["aktiv", "stoppet", "feil", "ferdig"];
const LEST = [true, false, undefined] as const;

type Merke = (paaSkjerm: boolean, lest: boolean | undefined, likeData: boolean) => boolean;
type Forventet = { bruk: "lokal" | "inn" | "lokalTilstand"; merke: Merke };
const ALDRI: Merke = () => false;
const ALLTID: Merke = () => true;
const endt = (i: Inn) => i === "feil" || i === "ferdig";
/** Ends now: marked unless it is on screen or the app said it is read. */
const slutterNaa: Merke = (p, lest) => !(p || lest === true);
/** Seen before: marked only when the copy brings other actions that are not on screen and not said read. */
const andreHandlinger: Merke = (p, lest, like) => !like && !p && lest !== true;

function forventet(foer: Foer, inn: Inn): Forventet {
  switch (foer) {
    case "ingen": return { bruk: "inn", merke: endt(inn) ? (_p, lest) => lest !== true : ALDRI };
    case "aktiv": return { bruk: "inn", merke: endt(inn) ? slutterNaa : ALDRI };
    case "stoppet":
      return { bruk: inn === "aktiv" ? "lokal" : inn === "stoppet" ? "inn" : "lokalTilstand", merke: ALDRI };
    case "feil":
      if (inn === "feil") return { bruk: "inn", merke: andreHandlinger };
      return inn === "ferdig" ? { bruk: "inn", merke: slutterNaa } : { bruk: "lokal", merke: ALDRI };
    case "ferdigUtenMerke":
      return inn === "ferdig" ? { bruk: "inn", merke: andreHandlinger } : { bruk: "lokal", merke: ALDRI };
    case "ferdigMedMerke":
      return { bruk: inn === "ferdig" ? "inn" : "lokal", merke: ALLTID };
  }
}

describe("avgjorTur", () => {
  for (const foer of FOER) {
    for (const inn of INN) {
      for (const paaSkjerm of [false, true]) {
        for (const lest of LEST) {
          for (const like of [true, false]) {
            const navn = `${foer} + ${inn}, ${paaSkjerm ? "on screen" : "off screen"}, lest ${String(lest)}, ` +
              `${like ? "same" : "other"} data`;
            it(navn, () => {
              const f = forventet(foer, inn);
              expect(avgjorTur(foer, inn, paaSkjerm, lest, like)).toEqual({ bruk: f.bruk, merke: f.merke(paaSkjerm, lest, like) });
            });
          }
        }
      }
    }
  }
});
