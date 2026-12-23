// bar/bar.css keeps the token contract (docs/bar-contract.md § The token list): it reads only listed tokens, defines
// none, has no fallback in var() and no literal colours, fonts or radii. The bar UI row cannot weaken these checks.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BAR_TOKENS } from "../bar";
import { cssBrudd, definerteTokens } from "../bar/kontrakt-test/css";

const css = readFileSync(new URL("../bar/bar.css", import.meta.url), "utf8");
const doc = readFileSync(new URL("../docs/bar-contract.md", import.meta.url), "utf8");

/** Tokens in the first column of the table under «## The token list» in the contract. */
function tokensIDok(): string[] {
  const del = doc.split(/^## The token list$/m)[1]?.split(/^## /m)[0] ?? "";
  return del.split("\n").filter((l) => l.startsWith("| `--"))
    .flatMap((l) => [...(l.split("|")[1] ?? "").matchAll(/`(--[\w-]+)`/g)].map((m) => m[1] ?? ""));
}

describe("bar/bar.css", () => {
  it("breaks none of the token rules", () => {
    expect(cssBrudd(css, BAR_TOKENS)).toEqual([]);
  });

  it("defines no custom property", () => {
    expect([...definerteTokens(css)]).toEqual([]);
  });

  it("uses every token in the list (the list is the CSS's real surface)", () => {
    expect(BAR_TOKENS.filter((t) => !css.includes(`var(${t})`))).toEqual([]);
  });

  it("BAR_TOKENS is exactly the table in docs/bar-contract.md", () => {
    expect([...BAR_TOKENS].sort()).toEqual(tokensIDok().sort());
  });
});

describe("cssBrudd catches what the contract forbids", () => {
  const brudd = (linje: string) => cssBrudd(`.a {\n  ${linje}\n}\n`, BAR_TOKENS);
  it.each([
    ["a hex colour", "color: #fff;"],
    ["an rgb() colour", "background: rgb(0 0 0 / 50%);"],
    ["an oklch() colour", "border-color: oklch(70% 0.1 200);"],
    ["a named colour", "border: 1px solid red;"],
    ["a gradient", "background: linear-gradient(var(--primary), var(--page));"],
    ["a custom-property declaration", "--x: 4px;"],
    ["a token outside the list", "color: var(--brand);"],
    ["a fallback in var()", "color: var(--ink, black);"],
    ["a literal font", "font-family: Inter, sans-serif;"],
    ["a literal radius", "border-radius: 8px;"],
    ["color-mix with a literal", "background: color-mix(in srgb, var(--primary) 20%, white);"],
  ])("%s", (_hva, linje) => {
    expect(brudd(linje)).not.toEqual([]);
  });

  it("allows tokens, color-mix of a token over transparent, and zero radius", () => {
    expect(brudd("background: color-mix(in srgb, var(--primary) 12%, transparent);")).toEqual([]);
    expect(brudd("border-radius: 0;")).toEqual([]);
    expect(brudd("box-shadow: 0 0 0 3px var(--primary-soft);")).toEqual([]);
  });
});

describe("the icon button and the CI workflow", () => {
  it(".cw-bar-icon is a positioned box, so a badge or a focus ring can sit on it", () => {
    const regel = /(?:^|\n)\.cw-bar-icon \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(regel).toMatch(/position:\s*relative/);
  });

  it("a link in an answer is underlined, whatever the site does with its own links", () => {
    const bar = readFileSync(new URL("../bar/bar.css", import.meta.url), "utf8");
    expect(bar).toMatch(/\.cw-bar-svar a \{[^}]*text-decoration: underline/);
  });

  it("every CI job states its token permissions, the tag guard included", () => {
    const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
    const jobber = ci.split(/^jobs:\n/m)[1]?.split(/^  (?=[\w-]+:\s*$)/m).filter(Boolean) ?? [];
    expect(jobber.length).toBeGreaterThanOrEqual(3);
    const uten = jobber.filter((j) => !/^ {4}permissions:\n(?: {6}[\w-]+: \w+\n)+/m.test(j)).map((j) => j.split(":")[0]);
    expect(uten).toEqual([]);
    const vakt = jobber.find((j) => j.startsWith("tag-guard:")) ?? "";
    expect(vakt).toMatch(/permissions:\n\s+contents: read/);
  });
});
