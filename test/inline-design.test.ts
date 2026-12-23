// klosser/inline/inline.css keeps the bar's token rules, and apps get it through the one stylesheet they already import.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BAR_TOKENS } from "../bar";
import { cssBrudd, definerteTokens } from "../bar/kontrakt-test/css";

const les = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

describe("klosser/inline/inline.css", () => {
  it("breaks none of the token rules and defines no custom property", () => {
    expect(cssBrudd(les("klosser/inline/inline.css"), BAR_TOKENS)).toEqual([]);
    expect([...definerteTokens(les("klosser/inline/inline.css"))]).toEqual([]);
  });

  it("is imported by bar.css before any rule, where @import counts", () => {
    const utenKommentar = les("bar/bar.css").replace(/\/\*[\s\S]*?\*\//g, "").trim();
    expect(utenKommentar.startsWith('@import "../klosser/inline/inline.css";')).toBe(true);
  });
});

describe("klosser/inline imports no editor", () => {
  it.each(["Inline.tsx", "Kort.tsx", "Valgliste.tsx", "useInlineOkt.ts", "usePlassering.ts", "useAngrelinje.ts"])(
    "%s", (f) => {
      const fra = [...les(`klosser/inline/${f}`).matchAll(/from "([^"]+)"/g)].map((m) => m[1] ?? "");
      expect(fra.filter((s) => s !== "react" && !s.startsWith("."))).toEqual([]);
    });
});
