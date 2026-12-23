// lese/lese.css keeps the bar's token contract, and touches as little as it can of the document it stands in.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BAR_TOKENS } from "../bar";
import { cssBrudd, definerteTokens } from "../bar/kontrakt-test/css";

const css = readFileSync(new URL("../lese/lese.css", import.meta.url), "utf8");
const egen = css.replace(/@import[^;]+;/g, "");

describe("lese/lese.css", () => {
  it("breaks none of the token rules, and defines no custom property", () => {
    expect(cssBrudd(egen, BAR_TOKENS)).toEqual([]);
    expect([...definerteTokens(egen)]).toEqual([]);
  });

  it("outside its own classes it touches only the marked text and the room for the panel", () => {
    const velgere = egen.replace(/\/\*[\s\S]*?\*\//g, "").split("{").slice(0, -1)
      .map((d) => d.split(/[};]/).at(-1)!.trim());
    const utenfor = velgere.flatMap((v) => v.split(",").map((x) => x.trim()))
      .filter((v) => v && !v.startsWith("@") && !v.startsWith(".cw-lese") && !/^(from|\d+%|\(.*\))$/.test(v));
    expect(utenfor).toEqual(["::highlight(cw-lese)", "html[data-cw-lese] body"]);
  });

  it("the field at the foot is 16px, the size iOS does not zoom in on", () => {
    expect(egen).toMatch(/\.cw-lese-felt input \{[^}]*font-size: 16px/);
  });
});
