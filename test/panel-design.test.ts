// panel/panel.css keeps the bar's token contract: a site that has given the bar its tokens has given the panel its own.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BAR_TOKENS } from "../bar";
import { cssBrudd, definerteTokens } from "../bar/kontrakt-test/css";

const les = (fil: string) => readFileSync(new URL(`../${fil}`, import.meta.url), "utf8");
/** The panel's own, and what it shares with the reading format. */
const css = `${les("panel/panel.css")}\n${les("klosser/gjest/gjest.css")}`;

describe("panel/panel.css", () => {
  it("breaks none of the token rules", () => {
    expect(cssBrudd(css.replace(/@import[^;]+;/g, ""), BAR_TOKENS)).toEqual([]);
  });

  it("defines no custom property", () => {
    expect([...definerteTokens(css)]).toEqual([]);
  });

  it("brings the shared parts' styles, and only touches what stands in a panel", () => {
    expect(css).toMatch(/@import "\.\.\/bar\/bar\.css";/);
    expect(css).toMatch(/@import "\.\.\/klosser\/gjest\/gjest\.css";/);
    const velgere = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]+;/g, "")
      .split("{").slice(0, -1).map((d) => d.split(/[};]/).at(-1)!.trim());
    const utenfor = velgere.flatMap((v) => v.split(",").map((x) => x.trim()))
      .filter((v) => v && !v.startsWith("@") && v !== "from" && !v.startsWith(".cw-panel"));
    expect(utenfor).toEqual([]);
  });

  it("keeps the field at the size iOS does not zoom in on", () => {
    expect(/\.cw-bar-field[^{]*\{[^}]*font-size/.test(css)).toBe(false);
  });
});
