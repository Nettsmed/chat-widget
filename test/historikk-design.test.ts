// klosser/historikk/historikk.css keeps the bar's token contract.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BAR_TOKENS } from "../bar";
import { cssBrudd, definerteTokens } from "../bar/kontrakt-test/css";

const css = readFileSync(new URL("../klosser/historikk/historikk.css", import.meta.url), "utf8");

describe("klosser/historikk/historikk.css", () => {
  it("breaks none of the token rules, and defines no custom property", () => {
    expect(cssBrudd(css, BAR_TOKENS)).toEqual([]);
    expect([...definerteTokens(css)]).toEqual([]);
  });

  it("only touches what stands in the list, and comes with the bar", () => {
    const velgere = css.replace(/\/\*[\s\S]*?\*\//g, "").split("{").slice(0, -1)
      .map((d) => d.split(/[};]/).at(-1)!.trim());
    expect(velgere.flatMap((v) => v.split(",").map((x) => x.trim()))
      .filter((v) => v && !v.startsWith("@") && !v.startsWith(".cw-hist"))).toEqual([]);
    expect(readFileSync(new URL("../bar/bar.css", import.meta.url), "utf8"))
      .toContain('@import "../klosser/historikk/historikk.css";');
  });

  it("the search field is 16px, the size iOS does not zoom in on", () => {
    expect(css).toMatch(/\.cw-hist-sok \{[^}]*font-size: 16px/);
  });
});
