// The three layers (docs/lag.md): the core knows no React and no format, the shared parts know no format, and a format
// never imports another. A fix in the core or the parts then reaches every format, and a format can change alone.
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const rot = fileURLToPath(new URL("../", import.meta.url));
const FORMATER = ["bar", "panel", "lese"];

const filer = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? filer(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []) : []);
const spesifikatorer = (src: string) =>
  [...src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g)].map((m) => m[1] ?? "");

/** `lag/fil imports what` for every import the rule refuses. A relative path is given as its place in the package. */
function brudd(lag: string, tillatt: (mal: string) => boolean): string[] {
  return filer(join(rot, lag)).flatMap((f) => spesifikatorer(readFileSync(f, "utf8"))
    .map((s) => (s.startsWith(".") ? relative(rot, join(dirname(f), s)) : s))
    .filter((mal) => !tillatt(mal))
    .map((mal) => `${relative(rot, f)} imports ${mal}`));
}

const REACT = /^(react|react-dom)(\/|$)/;
/** Two files of the first widget that the shared parts use too; apps scan `src/` for class names, so they stay there. */
const DELT_FRA_SRC = ["src/MessageText", "src/scrollStickiness"];

describe("layers", () => {
  it("there is something in each", () => {
    for (const lag of ["kjerne", "klosser", "bar"]) expect(filer(join(rot, lag)).length, lag).toBeGreaterThan(5);
  });

  it("kjerne/ imports only itself", () => {
    expect(brudd("kjerne", (m) => m.startsWith("kjerne/"))).toEqual([]);
  });

  it("klosser/ imports the core, itself and React, never a format", () => {
    expect(brudd("klosser", (m) => /^(kjerne|klosser)\//.test(m) || REACT.test(m) || DELT_FRA_SRC.includes(m)))
      .toEqual([]);
  });

  it.each(FORMATER)("%s/ imports no other format", (format) => {
    const andre = FORMATER.filter((f) => f !== format);
    expect(brudd(format, (m) => !andre.some((f) => m.startsWith(`${f}/`) || m.startsWith(`@nettsmed/chat-widget/${f}`))))
      .toEqual([]);
  });

  it("the rule sees a break: the bar does import React, and the parts do import the core", () => {
    expect(brudd("bar", (m) => !REACT.test(m)).length).toBeGreaterThan(0);
    expect(brudd("klosser", (m) => !m.startsWith("kjerne/")).length).toBeGreaterThan(0);
  });
});
