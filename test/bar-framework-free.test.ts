// Nothing under bar/ may import `ai`, `@ai-sdk/*`, `next/*` or the server surface: apps on `ai` 6 and 7 both import
// `@nettsmed/chat-widget/bar`, so it must not pull in either version (docs/bar-contract.md § What the package owns).
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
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
  const alle = filer(join(rot, "bar"));

  it("finds the bar files", () => {
    expect(alle.length).toBeGreaterThan(3);
  });

  it("no file under bar/ imports ai, @ai-sdk/*, next/* or server/", () => {
    const brudd = alle.flatMap((f) => spesifikatorer(readFileSync(f, "utf8"))
      .filter((s) => FORBUDT.some((re) => re.test(s)))
      .map((s) => `${relative(rot, f)} imports ${s}`));
    expect(brudd).toEqual([]);
  });
});
