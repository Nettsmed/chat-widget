// The decisions behind the mobile sheet: drag thresholds, the keyboard lift, the capsule's text and choice.
import { describe, expect, it } from "vitest";
import { kapselFor, kortTittel, medJobb, mmss, type BarJobb } from "../kjerne/jobber";
import { fartVedSlipp, kanDra, lasRetning, skalSkjule, skjulVarighet } from "../klosser/sveip";
import { synligFra } from "../klosser/tastatur";

describe("skalSkjule", () => {
  it.each([
    [95, 0, false], [96, 0, true], [300, 0, true],
    [20, 0.54, false], [20, 0.55, true],
    [300, -0.29, true], [300, -0.3, false], [300, -2, false],
  ])("%s px at %s px/ms → %s", (y, fart, skjul) => {
    expect(skalSkjule(y, fart)).toBe(skjul);
  });
});

describe("where a drag may start, and its direction", () => {
  it("grabber and head always, the thread only at its top, the field never", () => {
    expect(kanDra("handtak", 400)).toBe(true);
    expect(kanDra("traad", 0)).toBe(true);
    expect(kanDra("traad", 1)).toBe(false);
    expect(kanDra("annet", 0)).toBe(false);
  });

  it("waits 8 px, then takes a downward drag and lets the rest go", () => {
    expect(lasRetning(0, 7)).toBe("vent");
    expect(lasRetning(3, 8)).toBe("dra");
    expect(lasRetning(9, 4)).toBe("slipp");
    expect(lasRetning(0, -9)).toBe("slipp");
  });
});

describe("fartVedSlipp", () => {
  it("is the speed of the last 100 ms, signed", () => {
    expect(fartVedSlipp([{ t: 0, y: 0 }, { t: 200, y: 10 }, { t: 250, y: 60 }], 250)).toBe(1);
    expect(fartVedSlipp([{ t: 0, y: 100 }, { t: 50, y: 50 }], 60)).toBe(-1);
  });

  it("is 0 when the finger rested before it lifted, and without samples", () => {
    expect(fartVedSlipp([{ t: 0, y: 0 }, { t: 50, y: 80 }], 200)).toBe(0);
    expect(fartVedSlipp([], 10)).toBe(0);
  });

  it("the way out takes 140–260 ms", () => {
    expect([skjulVarighet(800, 0), skjulVarighet(800, 4), skjulVarighet(50, 9)]).toEqual([260, 200, 140]);
  });
});

describe("synligFra", () => {
  const vv = (height: number, mer = {}) => ({ width: 390, height, offsetLeft: 0, offsetTop: 0, scale: 1, ...mer });

  it("stands in what the keyboard leaves", () => {
    expect(synligFra(844, vv(508))).toEqual({ left: 0, top: 0, width: 390, height: 508, tastatur: true });
  });

  it("follows a visible area the browser scrolled down", () => {
    expect(synligFra(844, vv(508, { offsetTop: 100 }))).toMatchObject({ top: 100, height: 508, tastatur: true });
  });

  it("a change under 80 px is not a keyboard", () => {
    expect(synligFra(844, vv(765))).toBeNull();
    expect(synligFra(844, vv(764))).toMatchObject({ tastatur: true });
  });

  it("zoom is not a keyboard, but the sheet still stands in the visible part", () => {
    const zoom = { width: 195, scale: 2, offsetLeft: 60, offsetTop: 30 };
    expect(synligFra(844, vv(422, zoom))).toEqual({ left: 60, top: 30, width: 195, height: 422, tastatur: false });
    expect(synligFra(844, vv(254, zoom))).toMatchObject({ left: 60, width: 195, height: 254, tastatur: true });
  });
});

describe("the capsule", () => {
  const jobb = (samtaleId: string, tilstand: BarJobb["tilstand"]): BarJobb =>
    ({ samtaleId, turId: `t-${samtaleId}`, sporsmal: samtaleId, start: 0, tilstand });

  it("shows an ended answer before a running one, and counts the running", () => {
    expect(kapselFor([])).toBeNull();
    expect(kapselFor([jobb("a", "jobber"), jobb("b", "jobber")])).toMatchObject(
      { jobb: { samtaleId: "b" }, antall: 2 },
    );
    expect(kapselFor([jobb("a", "ferdig"), jobb("b", "jobber")])).toMatchObject(
      { jobb: { samtaleId: "a" }, antall: 1 },
    );
  });

  it("keeps one job per conversation", () => {
    expect(medJobb([jobb("a", "feil"), jobb("b", "jobber")], jobb("a", "jobber")).map((j) => j.samtaleId))
      .toEqual(["b", "a"]);
  });

  it("cuts a long question at a word and writes m:ss", () => {
    expect(kortTittel("  Hva er\nneste steg? ")).toBe("Hva er neste steg?");
    const lang = kortTittel("Finn alle åpne oppgaver i prosjektet og lag en liste");
    expect(lang).toBe("Finn alle åpne oppgaver i prosjektet og …");
    expect([mmss(0), mmss(59_999), mmss(61_000), mmss(-5)]).toEqual(["0:00", "0:59", "1:01", "0:00"]);
  });
});
