// A host that bundles its route to CommonJS (avtale.nettsmed.no) has no `import.meta.url`. Used while a file loads, it
// takes the whole route down before the first request, so it may only stand inside a function.
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("no server file uses import.meta while it loads", () => {
  const iToppen = readdirSync("server").filter((f) => f.endsWith(".ts")).flatMap((f) =>
    readFileSync(`server/${f}`, "utf8").split("\n").filter((l) => /^\S/.test(l) && !l.startsWith("//") && l.includes("import.meta"))
      .map((l) => `${f}: ${l}`));
  expect(iToppen).toEqual([]);
});
