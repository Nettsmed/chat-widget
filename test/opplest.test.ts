import { expect, it } from "vitest";
import { opplest } from "../kjerne/opplest";

it("says the words of an answer, not its markdown", () => {
  expect(opplest([
    "## Kort sagt", "", "Oppsigelsestiden er **tre måneder**. Se [punkt 3.3](#pkt-3.3) og `kode`.", "",
    "| Hva | Når |", "|---|:---:|", "| Varsel | 3 måneder |", "", "- Ett *viktig* punkt", "1. Først", "> Sitat",
  ].join("\n"))).toBe([
    "Kort sagt", "", "Oppsigelsestiden er tre måneder. Se punkt 3.3 og kode.", "",
    "Hva, Når", "Varsel, 3 måneder", "", "Ett viktig punkt", "1. Først", "Sitat",
  ].join("\n"));
});

it("leaves what is not markdown alone", () => {
  for (const t of ["2 * 3 * 4 = 24", "fil_navn_her.ts", "a - b", "-5 grader", "[uten lenke]", "10 % av 5*"]) expect(opplest(t)).toBe(t);
  expect(opplest("```ts\nconst a = b * c * d;\n```")).toBe("const a = b * c * d;");
});

it("a long, odd answer costs nothing", () => {
  const start = performance.now();
  opplest("**".repeat(20_000) + "[".repeat(20_000) + "|-".repeat(20_000) + "`".repeat(20_000));
  expect(performance.now() - start).toBeLessThan(1000);
});
