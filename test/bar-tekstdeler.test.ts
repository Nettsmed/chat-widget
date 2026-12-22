// Two text blocks in one answer (text, a tool, text again) are two paragraphs, not one glued line.
import { describe, expect, it } from "vitest";
import { fraUiMeldingsDeler } from "../bar/stream";

const samle = async (deler: unknown[]) => {
  let tekst = "";
  for await (const h of fraUiMeldingsDeler(deler)) {
    if (h.type === "tekst") tekst += h.delta;
    if (h.type === "erstatt") tekst = h.tekst;
  }
  return tekst;
};
const blokk = (id: string, ...biter: string[]) => [
  { type: "text-start", id }, ...biter.map((delta) => ({ type: "text-delta", id, delta })), { type: "text-end", id },
];
const start = { type: "start", messageId: "m" };
const slutt = { type: "finish" };

describe("text blocks in one answer", () => {
  it("get a paragraph break between them", async () => {
    expect(await samle([start, ...blokk("a", "Lager grafen."), { type: "tool-input-start", toolName: "graf" },
      ...blokk("b", "Grafen ", "under."), slutt])).toBe("Lager grafen.\n\nGrafen under.");
  });

  it.each([["Punkt\n", "Punkt\n\nMer"], ["Punkt\n\n", "Punkt\n\nMer"]])("only what is missing is added: %j", async (a, ut) => {
    expect(await samle([start, ...blokk("a", a), ...blokk("b", "Mer"), slutt])).toBe(ut);
  });

  it("one block, an empty block and a block that never gets text add nothing", async () => {
    expect(await samle([start, ...blokk("a", "Hei", " der"), slutt])).toBe("Hei der");
    expect(await samle([start, ...blokk("a"), ...blokk("b", "Hei"), ...blokk("c"), slutt])).toBe("Hei");
  });

  it("a step that is taken back takes its break with it", async () => {
    expect(await samle([start, { type: "start-step" }, ...blokk("a", "Først."), { type: "start-step" },
      ...blokk("b", "Feil"), { type: "reset-step" }, ...blokk("c", "Riktig."), slutt])).toBe("Først.\n\nRiktig.");
  });
});
