// Nothing under bar/ may import `ai`, `@ai-sdk/*`, `next/*` or the server surface: apps on `ai` 6 and 7 both import
// `@nettsmed/chat-widget/bar`, so it must not pull in either version (docs/bar-contract.md § What the package owns).
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const rot = fileURLToPath(new URL("../", import.meta.url));

function filer(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filer(join(dir, e.name)) : /\.(ts|tsx|js|mjs)$/.test(e.name) ? [join(dir, e.name)] : []);
}

/** Every module specifier in static imports, re-exports, dynamic import() and require(). */
const spesifikatorer = (src: string) =>
  [...src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g)].map((m) => m[1] ?? "");

const FORBUDT = [/^ai(\/|$)/, /^@ai-sdk\//, /^next(\/|$)/, /(^|\/)server(\/|$)/, /^@nettsmed\/chat-widget\/server/];

describe("bar surface is framework-free", () => {
  const alle = ["kjerne", "klosser", "bar"].flatMap((d) => filer(join(rot, d)));

  it("finds the bar files", () => {
    expect(alle.length).toBeGreaterThan(3);
  });

  it("no file under kjerne/, klosser/ or bar/ imports ai, @ai-sdk/*, next/* or server/", () => {
    const brudd = alle.flatMap((f) => spesifikatorer(readFileSync(f, "utf8"))
      .filter((s) => FORBUDT.some((re) => re.test(s)))
      .map((s) => `${relative(rot, f)} imports ${s}`));
    expect(brudd).toEqual([]);
  });
});

// The stream helpers for a route handler: `@nettsmed/chat-widget/bar/stream` pulls in no React, no markdown and no CSS.
describe("the stream entry is React-free", () => {
  const pakke = JSON.parse(readFileSync(join(rot, "package.json"), "utf8")) as {
    exports: Record<string, { default: string } | string>;
  };
  const inngang = (): string => {
    const e = pakke.exports["./bar/stream"];
    return join(rot, typeof e === "string" ? e : (e?.default ?? "missing"));
  };

  /** The relative files the entry reaches, and every bare specifier on the way. */
  function lukk(fil: string, sett = new Map<string, string[]>()): Map<string, string[]> {
    if (sett.has(fil)) return sett;
    const spes = spesifikatorer(readFileSync(fil, "utf8"));
    sett.set(fil, spes);
    for (const s of spes.filter((x) => x.startsWith("."))) {
      const kandidater = [s, `${s}.ts`, `${s}.tsx`, `${s}/index.ts`].map((k) => join(fil, "..", k));
      const funnet = kandidater.find((k) => /\.(ts|tsx)$/.test(k) && existsSync(k));
      lukk(funnet ?? join(fil, "..", s), sett);
    }
    return sett;
  }

  it("is exported beside ./bar, with the same helpers", async () => {
    expect(pakke.exports["./bar"]).toBeDefined();
    expect(pakke.exports["./bar/stream"]).toBeDefined();
    const [strom, bar] = await Promise.all([import(inngang()), import("../bar/index")]);
    for (const navn of ["tilNdjson", "fraNdjson", "avgrensStrom", "erBarHendelse", "erSlutt", "fraUiMeldingsDeler"]) {
      expect(strom[navn], navn).toBe(bar[navn as keyof typeof bar]);
    }
    expect(strom.BAR_TOKENS).toBe(bar.BAR_TOKENS);
  });

  it("reaches no React, react-dom, react-markdown, remark, css or .tsx file, and none of the forbidden", () => {
    const sett = lukk(inngang());
    const alle = [...sett.values()].flat();
    const rest = [...sett.keys()].map((f) => relative(rot, f));
    expect(rest.filter((f) => f.endsWith(".tsx") || f.endsWith(".css"))).toEqual([]);
    expect(alle.filter((s) => /^(react|react-dom|react-markdown|remark-gfm)(\/|$)/.test(s) || s.endsWith(".css")))
      .toEqual([]);
    expect(alle.filter((s) => FORBUDT.some((re) => re.test(s)))).toEqual([]);
    expect(rest).toContain("kjerne/ndjson.ts");
  });
});
