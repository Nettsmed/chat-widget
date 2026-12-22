// The one rule that decides whether an ended turn may act without a press (docs/bar-contract.md § Background
// conversations, «The hold marks»). It fails closed: an ended turn is held unless this store saw it end on screen, or
// the app said `lest: true` on that hand-in. A table over every case.
import { describe, expect, it } from "vitest";
import { avgjorTur, type Foer, type Inn } from "../bar/holdmerke";

const FOER: Foer[] = ["ingen", "aktiv", "stoppet", "ferdigUtenMerke", "ferdigMedMerke"];
const INN: Inn[] = ["aktiv", "stoppet", "ferdig"];
const LEST = [true, false, undefined] as const;

type Forventet = { bruk: "lokal" | "inn" | "lokalTilstand"; merke: (paaSkjerm: boolean, lest: boolean | undefined) => boolean };
const ALDRI = () => false;
const ALLTID = () => true;
const FORVENTET: Record<string, Forventet> = {
  "ingen/aktiv": { bruk: "inn", merke: ALDRI },
  "ingen/stoppet": { bruk: "inn", merke: ALDRI },
  "ingen/ferdig": { bruk: "inn", merke: (_p, lest) => lest !== true },
  "aktiv/aktiv": { bruk: "inn", merke: ALDRI },
  "aktiv/stoppet": { bruk: "inn", merke: ALDRI },
  "aktiv/ferdig": { bruk: "inn", merke: (p, lest) => !(p || lest === true) },
  "stoppet/aktiv": { bruk: "lokal", merke: ALDRI },
  "stoppet/stoppet": { bruk: "inn", merke: ALDRI },
  "stoppet/ferdig": { bruk: "lokalTilstand", merke: ALDRI },
  "ferdigUtenMerke/aktiv": { bruk: "lokal", merke: ALDRI },
  "ferdigUtenMerke/stoppet": { bruk: "lokal", merke: ALDRI },
  "ferdigUtenMerke/ferdig": { bruk: "inn", merke: ALDRI },
  "ferdigMedMerke/aktiv": { bruk: "lokal", merke: ALLTID },
  "ferdigMedMerke/stoppet": { bruk: "lokal", merke: ALLTID },
  "ferdigMedMerke/ferdig": { bruk: "inn", merke: ALLTID },
};

describe("avgjorTur", () => {
  for (const foer of FOER) {
    for (const inn of INN) {
      for (const paaSkjerm of [false, true]) {
        for (const lest of LEST) {
          const navn = `${foer} + ${inn}, ${paaSkjerm ? "on screen" : "off screen"}, lest ${String(lest)}`;
          it(navn, () => {
            const f = FORVENTET[`${foer}/${inn}`]!;
            expect(avgjorTur(foer, inn, paaSkjerm, lest)).toEqual({ bruk: f.bruk, merke: f.merke(paaSkjerm, lest) });
          });
        }
      }
    }
  }
});
