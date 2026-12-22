// The inline card's word diff: always adds up to both texts, reads as whole changes, and falls back to two blocks.
import { describe, expect, it } from "vitest";
import { ordDiff, type DiffDel } from "../bar";

const gammelAv = (d: DiffDel[]) => d.filter((x) => x.slag !== "lagt").map((x) => x.tekst).join("");
const nyAv = (d: DiffDel[]) => d.filter((x) => x.slag !== "fjernet").map((x) => x.tekst).join("");
const vis = (d: DiffDel[]) => d.map((x) => ({ lik: "", fjernet: "-", lagt: "+" })[x.slag] + x.tekst);

describe("ordDiff", () => {
  it("marks only the word that changed", () => {
    expect(vis(ordDiff("Vi kan ogås bruke AI her.", "Vi kan også bruke AI her.")))
      .toEqual(["Vi kan ", "-ogås", "+også", " bruke AI her."]);
  });

  it("reads two changed words in a row as one change, removed before added", () => {
    expect(vis(ordDiff("Dette er sykt mange løsninger i dag", "Dette er altfor få valg i dag")))
      .toEqual(["Dette er ", "-sykt mange løsninger", "+altfor få valg", " i dag"]);
  });

  it("keeps punctuation apart from words", () => {
    expect(vis(ordDiff("Hei på deg", "Hei på deg!"))).toEqual(["Hei på deg", "+!"]);
  });

  it("a pure removal shows nothing added", () => {
    expect(ordDiff("Dette er jo helt fint nå", "Dette er fint nå").some((d) => d.slag === "lagt")).toBe(false);
  });

  it("equal, empty and one-sided texts", () => {
    expect(ordDiff("", "")).toEqual([]);
    expect(vis(ordDiff("Likt", "Likt"))).toEqual(["Likt"]);
    expect(vis(ordDiff("", "Ny tekst"))).toEqual(["+Ny tekst"]);
    expect(vis(ordDiff("Borte", ""))).toEqual(["-Borte"]);
  });

  it("texts with little in common are two blocks, not a salad of words", () => {
    const d = ordDiff("Jeg vil bruke dette når jeg skriver i editoren", "Marker en setning og trykk på knappen jeg viste");
    expect(d.map((x) => x.slag)).toEqual(["fjernet", "lagt"]);
  });

  it("a text that grew many times over is two blocks, but one added at the end is not", () => {
    const setning = "Vi vil bruke AI der vi skriver.";
    const mange = Array.from({ length: 12 }, (_, i) => `${i}. ${setning}`).join(" ");
    expect(ordDiff("vi vil brkue AI der vi skirver.", mange).map((x) => x.slag)).toEqual(["fjernet", "lagt"]);
    expect(ordDiff(setning, `${setning} ${mange}`).map((x) => x.slag)).toEqual(["lik", "lagt"]);
  });

  it("a hard shortening is still a word diff, so what was kept shows", () => {
    const d = ordDiff("Vi ønsker jo helt klart å kunne bruke AI inline i alle tekster vi skriver", "Vi ønsker AI i tekster");
    expect(nyAv(d.filter((x) => x.slag === "lik"))).toContain("Vi ønsker");
    expect(d.length).toBeGreaterThan(2);
  });

  it("a very long rewrite falls back to old block and new block, fast", () => {
    const lang = (ord: string) => Array.from({ length: 6000 }, (_, i) => `${ord}${i}`).join(" ");
    const [a, b] = [lang("a"), lang("b")];
    const start = performance.now();
    expect(ordDiff(a, b)).toEqual([{ slag: "fjernet", tekst: a }, { slag: "lagt", tekst: b }]);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("a small change in a very long text is still a word diff", () => {
    const lang = Array.from({ length: 20000 }, (_, i) => `ord${i}`).join(" ");
    expect(vis(ordDiff(lang, lang.replace("ord777 ", "nytt ")))).toContain("+nytt");
  });

  it("always adds up to the old and the new text", () => {
    const ord = ["en", "to", " ", "  ", "\n", ",", ".", "æøå", "👍", "e\u0301", "**", "- "];
    let s = 7;
    const tilfeldig = (n: number) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
    const lag = () => Array.from({ length: tilfeldig(25) }, () => ord[tilfeldig(ord.length)]).join("");
    for (let i = 0; i < 2000; i++) {
      const [a, b] = [lag(), lag()];
      const d = ordDiff(a, b);
      expect([gammelAv(d), nyAv(d)]).toEqual([a, b]);
      expect(d.every((x) => x.tekst !== "")).toBe(true);
    }
  });
});
