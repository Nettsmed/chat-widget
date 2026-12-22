// Every name (types too) that `./bar` and `./bar/stream` exported in 0.23.0, before the files were moved into layers, is
// still there. An app that upgrades never meets a missing export.
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const BAR = [
  "AiBar", "AiBarHandle", "AiBarProps", "AiInline", "AiInlineHandle", "AiInlineProps", "AvbruddArsak", "BAR_TOKENS",
  "BarDataDel", "BarHendelse", "BarHendelseType", "BarMelding", "BarSlutt", "BarTekster", "BarToken", "BarTraad",
  "BarTur", "BarTurTilstand", "BarUtsending", "DiffDel", "FRI_HANDLING", "GrepUtfall", "InlineAngret",
  "InlineApenInfo", "InlineAvslag", "InlineBestilling", "InlineEkstra", "InlineForslag", "InlineHandling",
  "InlineMarkering", "InlineNyRunde", "InlineRekt", "InlineSend", "InlineSlag", "InlineStart", "InlineTekster",
  "InlineUtfall", "JobbStatus", "Kilde", "KontekstElement", "KontekstTast", "RadMerke", "RenderData", "RenderTekst",
  "STANDARD_INLINE_TEKSTER", "STANDARD_TEKSTER", "Samtale", "SamtaleInn", "SamtaleLager", "SamtaleLeverandor",
  "SamtaleOversikt", "SamtaleStatus", "SamtaleValg", "SamtaleVarsel", "Send", "Sporring", "Startforslag",
  "TOM_TRAAD", "TolkKommando", "Tolking", "UiDelerValg", "avbruddArsak", "avgrensStrom", "erBarHendelse",
  "erKontekstTast", "erMac", "erSlutt", "fraNdjson", "fraUiMeldingsDeler", "jobbTilSamtale", "lagSamtaleLager",
  "medHendelse", "ordDiff", "ryddTraad", "tilHistorikk", "tilNdjson", "useErMobil", "useKontekstRad",
  "useKontekstTast", "useSamtaleLager",
];
const STROM = [
  "BAR_TOKENS", "BarHendelse", "BarHendelseType", "BarMelding", "BarSlutt", "BarToken", "BarUtsending", "GrepUtfall",
  "Kilde", "KontekstElement", "Send", "TolkKommando", "Tolking", "UiDelerValg", "avgrensStrom", "erBarHendelse",
  "erSlutt", "fraNdjson", "fraUiMeldingsDeler", "tilNdjson",
];

const rot = fileURLToPath(new URL("../", import.meta.url));
const pakke = ["bar/index.ts", "bar/stream.ts", "kjerne/index.ts", "klosser/kroker.ts"].map((f) => rot + f);
const program = ts.createProgram(pakke, {
  module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX,
  target: ts.ScriptTarget.ES2022, skipLibCheck: true, types: [],
});
function navn(fil: string): string[] {
  const sjekker = program.getTypeChecker();
  const modul = sjekker.getSymbolAtLocation(program.getSourceFile(rot + fil)!)!;
  return sjekker.getExportsOfModule(modul).map((s) => s.name);
}

describe("exports", () => {
  it("./bar has every name it had", () => {
    expect(BAR.filter((n) => !navn("bar/index.ts").includes(n))).toEqual([]);
  });
  it("./bar/stream has every name it had", () => {
    expect(STROM.filter((n) => !navn("bar/stream.ts").includes(n))).toEqual([]);
  });
  it("the core gives the engine without the bar's commands", () => {
    const ut = navn("kjerne/index.ts");
    for (const n of ["sendFraRute", "lagSamtaleLager", "fraUiMeldingsDeler", "Send", "BarTraad"]) expect(ut).toContain(n);
    expect(ut).not.toContain("TolkKommando");
  });
  it("./kjerne/react gives the hooks", () => {
    expect(navn("klosser/kroker.ts")).toEqual(expect.arrayContaining(["useSamtale", "useStaINederst", "useSvarMelding"]));
  });
});
