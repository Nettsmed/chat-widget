// @vitest-environment jsdom
// The reading format: what the model gets to read, what goes on to the panel, and what is kept in the tab.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createRef, StrictMode, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Lesehjelp, LESE_ENGELSK, LESE_NORSK, type LesehjelpHandle, type LesehjelpProps, type LeseTekster } from "../lese";
import { lesMarkering, MAKS_MARKERT } from "../lese/markering";
import type { BarHendelse, BarUtsending, Send } from "../kjerne";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEKSTER: LeseTekster = { ...LESE_NORSK, tittel: "Spør om avtalen", hilsen: "Hva lurer du på?", plassholder: "Spør om avtalen …" };
const SITAT = "Avtalen kan sies opp med tre måneders varsel.";
const OM_SITAT = `Spørsmålet gjelder denne teksten på siden:\n\n«${SITAT}»\n\nForklar dette enklere`;
const NOKKEL = "cw-lese:avtale";

/** A route the test answers for, one event at a time. */
function lagRute() {
  type Kall = { melding: BarUtsending; signal: AbortSignal; gi: (...h: BarHendelse[]) => Promise<void> };
  const kall: Kall[] = [];
  const send: Send<null> = async function* (melding, _k, signal) {
    const ko: BarHendelse[] = [];
    let vekk = () => {};
    kall.push({ melding, signal, gi: (...h) => act(async () => { ko.push(...h); vekk(); await Promise.resolve(); }) });
    signal.addEventListener("abort", () => vekk());
    while (!signal.aborted) {
      const h = ko.shift();
      if (h) { yield h; if (h.type === "ferdig" || h.type === "feil") return; }
      else await new Promise<void>((f) => { vekk = f; });
    }
  };
  return { kall, send, siste: () => kall.at(-1)! };
}

let rot: Root;
let vert: HTMLDivElement;
let rute: ReturnType<typeof lagRute>;
let smal = false;

function Side(o: Partial<LesehjelpProps>) {
  const dok = useRef<HTMLElement>(null);
  return (
    <article ref={dok}>
      <p id="p1">{SITAT}</p>
      <input id="sidens-felt" />
      <Lesehjelp dokument={dok} kobling={rute.send} tekster={TEKSTER} sprak="nb" lagring="avtale"
        handlinger={[{ id: "forklar", navn: "Forklar enklere", sporsmal: "Forklar dette enklere" }]} {...o} />
    </article>
  );
}
const vis = async (o: Partial<LesehjelpProps> = {}) => act(async () => { rot.render(<StrictMode><Side {...o} /></StrictMode>); });
const finn = <T extends Element = HTMLElement>(velger: string) => vert.querySelector<T>(velger);
const knapp = (navn: string, i: string = "") => [...vert.querySelectorAll<HTMLElement>(`${i} button`)]
  .find((b) => (b.getAttribute("aria-label") ?? b.textContent)?.startsWith(navn))!;
const trykk = async (el: HTMLElement) => act(async () => { el.focus(); el.click(); });
const tast = async (el: Element, key: string, o: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...o });
  await act(async () => { el.dispatchEvent(e); });
  return e;
};
const skriv = async (el: HTMLInputElement | HTMLTextAreaElement, tekst: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, tekst);
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
const panel = () => finn(".cw-lese-dokk");
async function marker(node: Node = finn("#p1")!.firstChild!, til = node.textContent!.length) {
  await act(async () => {
    const r = document.createRange();
    r.setStart(node, 0);
    r.setEnd(node, til);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
    document.dispatchEvent(new Event("selectionchange"));
    await new Promise((f) => { setTimeout(f, 400); });
  });
}
/** Marks the paragraph, asks «Forklar enklere» in the card, and gets this answer. */
async function kortSvar(svar: string) {
  await marker();
  await trykk(finn(".cw-inline-pille")!);
  await trykk(knapp("Forklar enklere"));
  await rute.siste().gi({ type: "tekst", delta: svar }, { type: "ferdig" });
}
async function sporFot(tekst: string) {
  await skriv(finn<HTMLInputElement>(".cw-lese-felt input")!, tekst);
  await act(async () => { finn<HTMLFormElement>(".cw-lese-felt")!.requestSubmit(); });
}

beforeEach(() => {
  smal = false;
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("max-width") ? smal : media.includes("reduced-motion"), media,
    addEventListener: () => {}, removeEventListener: () => {},
  }));
  Range.prototype.getBoundingClientRect = () => new DOMRect(10, 10, 200, 20);
  Element.prototype.scrollIntoView = () => {};
  sessionStorage.clear();
  rute = lagRute();
  vert = document.body.appendChild(document.createElement("div"));
  rot = createRoot(vert);
});
afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  getSelection()?.removeAllRanges();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a question about marked text", () => {
  it("puts the text into the words the model reads, and answers in a card that never offers to change the document", async () => {
    await vis();
    await kortSvar("Si fra tre måneder før.");
    expect(rute.siste().melding.tekst).toBe(OM_SITAT);
    const kort = finn(".cw-inline-kort")!;
    expect(kort.textContent).toContain("Si fra tre måneder før.");
    expect(kort.textContent).toContain("Svaret er laget av KI og kan være feil.");
    expect(kort.textContent).not.toMatch(/Godta|Sett inn/);
    expect(finn("#p1")!.textContent).toBe(SITAT);
  });

  it("the field at the foot never lies over the card", async () => {
    await vis();
    const borte = () => finn(".cw-lese-felt")!.hasAttribute("inert");
    expect(borte()).toBe(false);
    await kortSvar("Si fra tre måneder før.");
    expect(borte()).toBe(true);
    await trykk(knapp("Lukk", ".cw-inline-kort"));
    expect(borte()).toBe(false);
  });

  it("«Spør videre» takes the quote, the question and the answer on, and the next question brings them along", async () => {
    await vis();
    await kortSvar("Si fra tre måneder før.");
    await trykk(knapp("Spør videre"));
    expect(finn(".cw-inline-kort")).toBeNull();
    expect(panel()!.querySelector(".cw-lese-sitat")!.textContent).toBe(SITAT);
    expect(panel()!.textContent).toContain("Forklar dette enklere");
    expect(panel()!.textContent).toContain("Si fra tre måneder før.");
    const felt = panel()!.querySelector("textarea")!;
    await skriv(felt, "Og om vi sier opp i mars?");
    await tast(felt, "Enter");
    expect(rute.siste().melding.tekst).toBe("Og om vi sier opp i mars?");
    expect(rute.siste().melding.historikk).toEqual([
      { rolle: "bruker", tekst: OM_SITAT }, { rolle: "assistent", tekst: "Si fra tre måneder før." },
    ]);
  });

  it("while the panel answers, «Spør videre» says to wait and keeps the card", async () => {
    await vis();
    await sporFot("Hva koster det?");
    await kortSvar("Si fra tre måneder før.");
    await trykk(knapp("Spør videre"));
    expect(finn(".cw-inline-kort")!.textContent).toContain("Vent til svaret i panelet er ferdig.");
    expect(panel()!.querySelector(".cw-lese-sitat")).toBeNull();
  });

  it("the quote follows the conversation to the next page in the tab", async () => {
    await vis();
    await kortSvar("Si fra tre måneder før.");
    await trykk(knapp("Spør videre"));
    await act(async () => { window.dispatchEvent(new Event("pagehide")); rot.unmount(); });
    rot = createRoot(vert);
    await vis();
    expect(panel()!.querySelector(".cw-lese-sitat")!.textContent).toBe(SITAT);
  });

  it("only text in the document itself counts, and not a whole page of it", async () => {
    await vis();
    const dok = finn("article")!;
    await marker();
    expect(lesMarkering(dok)!.tekst).toBe(SITAT);
    await marker(finn("#p1")!.firstChild!, 2);
    expect(lesMarkering(dok)).toBeNull();
    const utenfor = document.body.appendChild(document.createElement("p"));
    utenfor.textContent = "Dette står i menyen.";
    await marker(utenfor.firstChild!);
    expect(lesMarkering(dok)).toBeNull();
    const lang = dok.appendChild(document.createElement("p"));
    lang.textContent = "a".repeat(MAKS_MARKERT + 1);
    await marker(lang.firstChild!);
    expect(lesMarkering(dok)).toBeNull();
    lang.remove();
  });
});

describe("the field at the foot", () => {
  it("opens the panel with the question asked, and steps aside", async () => {
    await vis();
    await sporFot("  Hva koster det?  ");
    expect(rute.siste().melding.tekst).toBe("Hva koster det?");
    expect(panel()).not.toBeNull();
    expect(finn(".cw-lese-felt")!.hasAttribute("inert")).toBe(true);
    expect(finn<HTMLInputElement>(".cw-lese-felt input")!.value).toBe("");
  });

  it("stands over the text's own column, also when the page in the document changes", async () => {
    const boks = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this.id === "p1" ? new DOMRect(100, 0, 500, 20) : new DOMRect(0, 0, 900, 700);
    });
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1000);
    const felt = () => finn<HTMLElement>(".cw-lese-felt")!.style;
    await vis({ spalte: "#p1" });
    expect([felt().left, felt().width]).toEqual(["100px", "500px"]);
    await act(async () => { finn("#p1")!.id = "borte"; window.dispatchEvent(new Event("resize")); });
    expect([felt().left, felt().width]).toEqual(["148px", "620px"]);
    boks.mockRestore();
  });

  it("without a question it only opens the panel", async () => {
    await vis();
    await sporFot("");
    expect(panel()).not.toBeNull();
    expect(rute.kall).toHaveLength(0);
  });

  it("keeps what was written when an answer already runs", async () => {
    await vis();
    await sporFot("Hva koster det?");
    await trykk(knapp("Lukk", ".cw-lese-dokk"));
    await sporFot("Og oppsigelse?");
    expect(rute.kall).toHaveLength(1);
    expect(finn<HTMLInputElement>(".cw-lese-felt input")!.value).toBe("Og oppsigelse?");
  });
});

describe("open and close", () => {
  it("⌘J opens and closes, and a site that uses the key keeps it", async () => {
    await vis();
    expect((await tast(document.body, "j", { metaKey: true })).defaultPrevented).toBe(true);
    expect(panel()).not.toBeNull();
    await tast(document.body, "j", { ctrlKey: true });
    expect(panel()).toBeNull();
    await vis({ snarveier: false });
    expect((await tast(document.body, "j", { metaKey: true })).defaultPrevented).toBe(false);
    expect(panel()).toBeNull();
  });

  it("the page gets its room back when the panel closes", async () => {
    await vis();
    await tast(document.body, "j", { metaKey: true });
    expect(document.documentElement.hasAttribute("data-cw-lese")).toBe(true);
    await tast(panel()!.querySelector("textarea")!, "Escape");
    expect(panel()).toBeNull();
    expect(document.documentElement.hasAttribute("data-cw-lese")).toBe(false);
  });

  it("on a phone it is a sheet, and the page keeps its width", async () => {
    smal = true;
    await vis();
    await sporFot("");
    expect(finn('[role="dialog"]')!.getAttribute("aria-label")).toBe("Spør om avtalen");
    expect(panel()).toBeNull();
    expect(document.documentElement.hasAttribute("data-cw-lese")).toBe(false);
  });
});

describe("links in an answer", () => {
  const lenke = async (href: string) => {
    await sporFot("Hvor står det?");
    await rute.siste().gi({ type: "tekst", delta: `Se [punktet](${href}).` }, { type: "ferdig" });
    const a = finn<HTMLAnchorElement>(".cw-bar-svar a")!;
    const e = new MouseEvent("click", { bubbles: true, cancelable: true });
    // Never let jsdom navigate: only whether the format took the press is of interest.
    let tatt = false;
    const sist = (x: Event) => { tatt = x.defaultPrevented; x.preventDefault(); };
    window.addEventListener("click", sist);
    await act(async () => { a.dispatchEvent(e); await new Promise((f) => { setTimeout(f, 80); }); });
    window.removeEventListener("click", sist);
    return tatt;
  };

  it("one to a place on the page goes there, with the focus", async () => {
    await vis();
    expect(await lenke("#p1")).toBe(true);
    expect(document.activeElement).toBe(finn("#p1"));
  });

  it("an empty anchor shows what stands after it", async () => {
    await vis();
    finn("#p1")!.insertAdjacentHTML("beforebegin", '<span id="pkt-1.1"></span>');
    expect(await lenke("#pkt-1.1")).toBe(true);
    expect(document.activeElement).toBe(finn("#p1"));
    finn("#pkt-1\\.1")!.remove();
  });

  it("on a phone the sheet closes first", async () => {
    smal = true;
    await vis();
    expect(await lenke("#p1")).toBe(true);
    expect(finn('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(finn("#p1"));
  });

  it("any other is left to the browser", async () => {
    await vis();
    expect(await lenke("#finnes-ikke")).toBe(false);
  });
});

describe("what is kept, and what the site hears", () => {
  it("a reader who asks nothing leaves nothing, and one question is kept under the document's own key", async () => {
    await vis();
    await tast(document.body, "j", { metaKey: true });
    await tast(document.body, "j", { metaKey: true });
    expect(sessionStorage.length).toBe(0);
    await sporFot("Hva koster det?");
    await rute.siste().gi({ type: "tekst", delta: "1 490 kroner." }, { type: "ferdig" });
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(Object.keys(sessionStorage)).toEqual([NOKKEL]);
  });

  it("another document has a conversation of its own", async () => {
    await vis();
    await sporFot("Hva koster det?");
    await rute.siste().gi({ type: "tekst", delta: "1 490 kroner." }, { type: "ferdig" });
    await vis({ lagring: "en-annen" });
    if (!panel()) await tast(document.body, "j", { metaKey: true });
    expect(panel()!.textContent).toContain("Hva lurer du på?");
    expect(panel()!.textContent).not.toContain("1 490 kroner.");
  });

  const lagret = () => Object.fromEntries(Object.entries({ ...sessionStorage }).map(([k, v]) => [k, JSON.parse(v as string).traad.turer.map((t: { sporsmal: string }) => t.sporsmal)]));

  it("a reader who turns out to be logged in keeps the panel and the question, after what that login asked before", async () => {
    await vis({ eier: "k-1" });
    await sporFot("Før");
    await rute.siste().gi({ type: "tekst", delta: "Svar 1." }, { type: "ferdig" });
    await act(async () => { rot.unmount(); });
    rot = createRoot(vert);
    await vis();
    expect(vert.textContent).not.toContain("Svar 1.");
    await sporFot("Nå");
    await rute.siste().gi({ type: "tekst", delta: "Svar 2." }, { type: "ferdig" });
    const felt = panel()!.querySelector("textarea")!;
    await skriv(felt, "Halvskrevet");
    await vis({ eier: "k-1" });
    expect(panel()!.textContent).toMatch(/Svar 1\.[\s\S]*Svar 2\./);
    expect(panel()!.querySelector("textarea")!.value).toBe("Halvskrevet");
    expect(lagret()).toEqual({ [`${NOKKEL}:k-1`]: ["Før", "Nå"] });
  });

  it("an answer that runs when the login is known ends under the key it was asked with, and moves then", async () => {
    await vis();
    await sporFot("Nå");
    await rute.siste().gi({ type: "tekst", delta: "Halvt" });
    await vis({ eier: "k-1" });
    expect(Object.keys(lagret())).toEqual([NOKKEL]);
    await rute.siste().gi({ type: "tekst", delta: " og helt." }, { type: "ferdig" });
    expect(panel()!.textContent).toContain("Halvt og helt.");
    expect(lagret()).toEqual({ [`${NOKKEL}:k-1`]: ["Nå"] });
  });

  it("another login, and none again, see nothing of the one before", async () => {
    await vis({ eier: "k-1" });
    await sporFot("Hemmelig?");
    await rute.siste().gi({ type: "tekst", delta: "Bare for k-1." }, { type: "ferdig" });
    for (const eier of ["k-2", undefined]) {
      await vis({ eier });
      if (!panel()) await tast(document.body, "j", { metaKey: true });
      expect(vert.textContent).not.toMatch(/Hemmelig|Bare for k-1/);
    }
    expect(Object.keys(lagret()).filter((k) => lagret()[k].length)).toEqual([`${NOKKEL}:k-1`]);
  });

  it("glem() leaves nothing, also when the page goes away right after", async () => {
    const ref = createRef<LesehjelpHandle>();
    await vis({ eier: "k-1", ref });
    await sporFot("Hemmelig?");
    await rute.siste().gi({ type: "tekst", delta: "Bare for k-1." }, { type: "ferdig" });
    await act(async () => { ref.current!.glem(); });
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(panel()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("tells the site what happened, never what was written", async () => {
    const onHendelse = vi.fn();
    await vis({ onHendelse });
    await kortSvar("Si fra tre måneder før.");
    await sporFot("Hva koster det?");
    expect(onHendelse.mock.calls).toEqual([["spurt-markert"], ["apnet"], ["spurt"]]);
  });

  it("both languages have every text", () => {
    const nokler = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? nokler(v).map((x) => `${k}.${x}`) : [k])).sort();
    expect(nokler(LESE_ENGELSK)).toEqual(nokler(LESE_NORSK));
    for (const t of [LESE_NORSK, LESE_ENGELSK]) expect(t.omSitat).toMatch(/\{sitat\}[\s\S]*\{sporsmal\}/);
  });
});
