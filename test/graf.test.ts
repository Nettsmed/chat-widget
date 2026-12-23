// The chart tool (docs/graf.md): every number comes from a tool's own answer, and a refused call says what to choose.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { jsonSchema, tool } from "ai";
import { BAR_TOKENS } from "../bar";
import { cssBrudd, definerteTokens } from "../bar/kontrakt-test/css";
import { erGrafData, GRAF_VERKTOY, lagGrafKilder, MAKS_KATEGORIER } from "../kjerne/graf";
import { akseSteg, etiketter, linjestykker, skrivDato, skrivVerdi } from "../klosser/graf-tegning";

const ARR = { data: { steg: "maaned", punkter: [
  { dato: "2026-08-31", arrOre: 30_869_700, antallApper: 21, forrigeMaaned: { arrProsent: "5.9" } },
  { dato: "2026-07-31", arrOre: 29_151_300, antallApper: 20, forrigeMaaned: null },
  { dato: "2026-09-30", arrOre: null, antallApper: 22, forrigeMaaned: { arrProsent: "-6.7" } },
] } };
const bestilling = (b: object = {}) => ({
  verktoy: "arr_serie", x: "dato", serier: [{ felt: "arrOre", navn: "ARR" }], tittel: "ARR", enhet: "ore", ...b,
});
function lag(b: object = {}, svar: unknown = ARR) {
  const k = lagGrafKilder();
  k.husk("arr_serie", svar);
  return k.lag(bestilling(b));
}
const graf = (b: object = {}, svar: unknown = ARR) => {
  const u = lag(b, svar);
  if (!u.ok) throw new Error(u.feil);
  return u.graf;
};
const feil = (b: object = {}, svar: unknown = ARR) => {
  const u = lag(b, svar);
  return u.ok ? "" : u.feil;
};

describe("lagGrafKilder", () => {
  it("draws a tool's own numbers in the order of time, and keeps a gap a gap", () => {
    expect(graf()).toEqual({
      tittel: "ARR", graftype: "linje", akse: "tid", akseNavn: "dato", enhet: "ore", serier: [{ navn: "ARR" }], kilde: "arr_serie",
      punkter: [{ x: "2026-07-31", verdier: [29_151_300] }, { x: "2026-08-31", verdier: [30_869_700] }, { x: "2026-09-30", verdier: [null] }],
    });
  });

  it("takes no number from the model: values in the call are not used", () => {
    expect(graf({ punkter: [{ x: "2026-07-31", verdier: [1] }] })).toEqual(graf());
  });

  it("reads the same from JSON text, and by the whole path or its end", () => {
    expect(graf({}, JSON.stringify(ARR))).toEqual(graf());
    for (const rader of ["data.punkter", "punkter"]) expect(graf({ rader })).toEqual(graf());
  });

  it("lets the column's name decide the unit, so øre is never read as kroner", () => {
    expect(graf({ enhet: "kr" }).enhet).toBe("ore");
    expect(graf({ enhet: "antall", serier: [{ felt: "forrigeMaaned.arrProsent", navn: "Endring" }] }))
      .toMatchObject({ enhet: "prosent", punkter: [{ verdier: [null] }, { verdier: [5.9] }, { verdier: [-6.7] }] });
  });

  it("refuses two units on one axis", () => {
    expect(feil({ enhet: "antall", serier: [{ felt: "arrOre", navn: "ARR" }, { felt: "antallApper", navn: "Apper" }] }))
      .toContain("one chart for each unit");
  });

  it("keeps the latest dates, and says how many there were", () => {
    expect(graf({ antall: 2 })).toMatchObject({ totalt: 3, punkter: [{ x: "2026-08-31" }, { x: "2026-09-30" }] });
  });

  it("puts the largest name first, unless the names have an order of their own", () => {
    const rader = [["a", 1], ["b", 3], ["c", 2]].map(([navn, n]) => ({ navn, n }));
    const b = { x: "navn", serier: [{ felt: "n", navn: "N" }], enhet: "antall", graftype: "linje" };
    expect(graf(b, rader)).toMatchObject({ akse: "kategori", graftype: "soyle", punkter: [{ x: "b" }, { x: "c" }, { x: "a" }] });
    expect(graf({ ...b, rekkefolge: "gitt" }, rader).punkter.map((p) => p.x)).toEqual(["a", "b", "c"]);
    const uker = [{ navn: "2026-W01", n: 1 }, { navn: "2026-W02", n: 9 }];
    expect(graf(b, uker).punkter.map((p) => p.x)).toEqual(["2026-W01", "2026-W02"]);
    const mange = Array.from({ length: 50 }, (_, i) => ({ navn: `n${i}`, n: i }));
    expect(graf(b, mange)).toMatchObject({ totalt: 50, punkter: { length: MAKS_KATEGORIER } });
  });

  it("says what can be chosen when the call is wrong", () => {
    expect(lagGrafKilder().lag(bestilling())).toMatchObject({ ok: false, feil: expect.stringContaining("No tool has answered yet") });
    expect(feil({ verktoy: "nokkeltall" })).toContain("arr_serie");
    expect(feil({ x: "maaned" })).toContain("dato, arrOre, antallApper, forrigeMaaned.arrProsent");
    expect(feil({}, { a: [{ dato: "2026-01" }], b: [{ navn: "x" }] })).toMatch(/«a» \(dato\); «b» \(navn\)/);
    expect(feil({ serier: [{ felt: "dato", navn: "Dato" }] })).toContain("not a number");
    expect(feil({}, [{ dato: "2026-01-31", arrOre: 1 }, { dato: "2026-01-31", arrOre: 2 }])).toContain("same «dato»");
    expect(feil({}, "Ingen treff")).toContain("no list of rows");
  });

  it("refuses input outside the schema, and never reads an inherited field", () => {
    for (const b of [{ serier: [] }, { enhet: "usd" }, { antall: 0 }, { graftype: "kake" }, { tittel: "" }]) expect(feil(b)).not.toBe("");
    expect(lagGrafKilder().lag(null).ok).toBe(false);
    expect(feil({ serier: [{ felt: "constructor.length", navn: "x" }] })).toContain("No column");
  });

  it("has a schema that lists every field the reader takes", () => {
    expect(Object.keys(GRAF_VERKTOY.skjema.properties).sort())
      .toEqual(["akseNavn", "antall", "enhet", "graftype", "rader", "rekkefolge", "serier", "tittel", "verktoy", "x"]);
  });
});

describe("erGrafData", () => {
  it("takes what the tool made, also after storage, and nothing else", () => {
    expect(erGrafData(JSON.parse(JSON.stringify(graf())))).toBe(true);
    for (const v of [null, "x", {}, { ...graf(), punkter: [] }, { ...graf(), punkter: [{ x: "2026-01", verdier: ["1"] }] },
      { ...graf(), punkter: [{ x: "i dag", verdier: [1] }] }, { ...graf(), enhet: "usd" }]) expect(erGrafData(v)).toBe(false);
  });
});

describe("drawing", () => {
  const vanlig = (s: string) => s.replace(/\s/g, " ");

  it("writes øre as kroner and minutes as hours", () => {
    expect(vanlig(skrivVerdi(54_730_700, "ore", "nb-NO"))).toMatch(/547 307/);
    expect(vanlig(skrivVerdi(90, "minutter", "nb-NO"))).toBe("1,5 t");
    expect(vanlig(skrivVerdi(-4.2, "prosent", "nb-NO"))).toMatch(/4,2 %/);
  });

  it("starts bars at 0, takes a line close when it lies far from 0, and holds one value or only zeros", () => {
    expect(akseSteg([90, 100], true)[0]).toBe(0);
    expect(akseSteg([90, 100], false)[0]).toBeGreaterThan(0);
    expect(akseSteg([-5, 20], true)).toContain(0);
    for (const v of [[0], [7], [-3], [0.004]]) {
      const s = akseSteg(v, true);
      expect(s.length, String(v)).toBeGreaterThan(1);
      expect(s[0]! <= Math.min(...v, 0) && s.at(-1)! >= Math.max(...v, 0), String(v)).toBe(true);
    }
  });

  it("writes months for one point a month, and days when there are more", () => {
    expect(skrivDato(graf(), "nb-NO").hel("2026-07-31")).toBe("juli 2026");
    const dager = graf({}, [{ dato: "2026-07-01", arrOre: 1 }, { dato: "2026-07-02", arrOre: 2 }]);
    expect(skrivDato(dager, "nb-NO").hel("2026-07-02")).toBe("2. juli 2026");
  });

  it("labels as many points as fit, always the last, and breaks the line at a gap", () => {
    expect([...etiketter([0, 10, 20, 30], 15)].sort()).toEqual([1, 3]);
    expect(linjestykker([0, 1, 2, 3], [5, null, 6, 7])).toEqual(["M0.0 5.0", "M2.0 6.0L3.0 7.0"]);
  });
});

describe("klosser/graf.css", () => {
  const css = readFileSync(new URL("../klosser/graf.css", import.meta.url), "utf8");
  it("keeps the bar's token contract", () => {
    expect(cssBrudd(css, BAR_TOKENS)).toEqual([]);
    expect([...definerteTokens(css)]).toEqual([]);
  });
});

describe("the tool's schema", () => {
  it("goes straight into the AI SDK's tool, as docs/graf.md shows (typecheck)", async () => {
    const vis = tool({ inputSchema: jsonSchema(GRAF_VERKTOY.skjema), execute: async (input: unknown) => lagGrafKilder().lag(input).ok });
    expect(await (vis.inputSchema as { jsonSchema: unknown }).jsonSchema).toEqual(GRAF_VERKTOY.skjema);
    // The type Anthropic's SDK has for `input_schema`.
    const anthropic: { type: "object"; properties?: unknown; required?: string[] | null; [k: string]: unknown } = GRAF_VERKTOY.skjema;
    expect(Object.keys(anthropic.properties as object)).toEqual(expect.arrayContaining(anthropic.required!));
  });
});
