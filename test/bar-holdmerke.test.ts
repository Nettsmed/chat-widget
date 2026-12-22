// The one rule that decides whether a copy of a turn may act without a press (docs/bar-contract.md § Background
// conversations, «The hold marks»). It is turned round: any copy that is not running is HELD unless one of four things
// is true. The expectation below is that sentence, written as early returns and not as the code's own switch, over every
// combination. `bruk` (what we take from the copy) is a separate table.
import { describe, expect, it } from "vitest";
import { avgjorTur, likeData, type Foer, type Inn } from "../kjerne/holdmerke";

const FOER: Foer[] = ["ingen", "aktiv", "stoppet", "feil", "ferdigUtenMerke", "ferdigMedMerke"];
const INN: Inn[] = ["aktiv", "stoppet", "feil", "ferdig"];
const LEST = [true, false, undefined] as const;

type Bruk = "lokal" | "inn" | "lokalTilstand";
function forventetBruk(foer: Foer, inn: Inn): Bruk {
  if (foer === "stoppet") return inn === "aktiv" ? "lokal" : "lokalTilstand";
  if (foer === "feil") return inn === "feil" || inn === "ferdig" ? "inn" : "lokal";
  if (foer === "ferdigUtenMerke" || foer === "ferdigMedMerke") return inn === "ferdig" ? "inn" : "lokal";
  return "inn";
}

/** Held unless: nothing new comes from it, the app said read, it is on screen and we had it, or we had it and its parts are ours. */
function forventetMerke(foer: Foer, inn: Inn, paaSkjerm: boolean, lest: boolean | undefined, like: boolean): boolean {
  if (foer === "ferdigMedMerke") return true;
  if (inn === "aktiv") return false;
  if (forventetBruk(foer, inn) !== "inn") return false;
  if (lest === true) return false;
  if (foer !== "ingen" && paaSkjerm) return false;
  const hadEnded = foer === "feil" || foer === "ferdigUtenMerke" || foer === "stoppet";
  if (hadEnded && like) return false;
  return true;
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
              expect(avgjorTur(foer, inn, paaSkjerm, lest, like))
                .toEqual({ bruk: forventetBruk(foer, inn), merke: forventetMerke(foer, inn, paaSkjerm, lest, like) });
            });
          }
        }
      }
    }
  }

  it("a stopped copy with parts is held when it comes from nothing, from running or from stopped (off screen)", () => {
    expect(avgjorTur("ingen", "stoppet", false, undefined, false).merke).toBe(true);
    expect(avgjorTur("aktiv", "stoppet", false, undefined, false).merke).toBe(true);
    expect(avgjorTur("stoppet", "stoppet", false, undefined, false)).toEqual({ bruk: "lokalTilstand", merke: false });
  });
});

describe("likeData", () => {
  const d = (verdi: unknown) => [{ navn: "x", verdi }];
  it("compares plain values by value and in order", () => {
    expect(likeData(d({ a: [1, { b: 2 }] }), d({ a: [1, { b: 2 }] }))).toBe(true);
    expect(likeData(d({ a: 1 }), d({ a: 2 }))).toBe(false);
    expect(likeData(d([1, 2]), d([2, 1]))).toBe(false);
    expect(likeData(d([]), d({}))).toBe(false);
  });
  it("holds on anything it cannot compare", () => {
    const t = new Date(0);
    expect(likeData(d(t), d(new Date(0)))).toBe(false);
    expect(likeData(d(new Map()), d(new Map()))).toBe(false);
    expect(likeData(d(() => 1), d(() => 1))).toBe(false);
    class A { a = 1; }
    expect(likeData(d(new A()), d(new A()))).toBe(false);
    expect(likeData(d({ a: undefined }), d({ b: undefined }))).toBe(false);
    const ring: Record<string, unknown> = {};
    ring.self = ring;
    expect(likeData(d(ring), d(ring))).toBe(false);
  });
});
