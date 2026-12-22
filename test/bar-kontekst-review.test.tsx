// @vitest-environment jsdom
// Review of the context chips: a held key never sends or removes more than it began with, the key rule for the app's
// rows, and the smaller faults the independent review found.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import {
  AiBar, KontekstTast, erKontekstTast, STANDARD_TEKSTER, type KontekstElement, type Send, type TolkKommando,
} from "../bar";
import { barKontrakt } from "../bar/kontrakt-test";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A: KontekstElement = { id: "a", label: "Rad A" };
const B: KontekstElement = { id: "b", label: "Rad B" };
const C: KontekstElement = { id: "c", label: "Rad C" };

let rot: Root;
let vert: HTMLDivElement;

beforeEach(() => {
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});

afterEach(() => {
  act(() => rot.unmount());
  vert.remove();
  vi.restoreAllMocks();
});

const svar: Send<null> = async function* () { yield { type: "ferdig", id: "s1" }; };

/** An app that owns the list: ✕ takes the item out. */
function tegn(start: KontekstElement[], tolk?: TolkKommando<null>) {
  const kjor = vi.fn(async () => ({ ok: true as const, melding: "Kjørt" }));
  const t = tolk ?? vi.fn<TolkKommando<null>>((tekst) => (
    tekst.startsWith("w") ? { slag: "grep", beskrivelse: "Venter", kjor }
      : tekst ? { slag: "ai", tekst } : { slag: "tom" }
  ));
  const send = vi.fn(svar);
  const fjernet: string[] = [];
  function App({ liste: l0 }: { liste: KontekstElement[] }) {
    const [liste, settListe] = useState(l0);
    return <AiBar tolkKommando={t} send={send} kontekst={null} kontekstListe={liste}
      onFjernKontekst={(id) => { fjernet.push(id); settListe((x) => x.filter((k) => k.id !== id)); }} />;
  }
  const vis = (l: KontekstElement[]) => act(() => rot.render(<App liste={l} />));
  vis(start);
  return { kjor, send, tolk: t, fjernet };
}

const felt = () => vert.querySelector("textarea") as HTMLTextAreaElement;
const knapp = (navn: string) => vert.querySelector<HTMLButtonElement>(`button[aria-label^="${navn}"]`)!;
const status = () => vert.querySelector(".cw-bar-sr");
function skriv(tekst: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => { setter?.call(felt(), tekst); felt().dispatchEvent(new Event("input", { bubbles: true })); });
}

/** One key event; a button then does what a browser does: Enter and Space click it unless the keydown is stopped. */
function trykk(mal: Element, key: string, repeat: boolean) {
  const e = new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true });
  act(() => { mal.dispatchEvent(e); });
  return e;
}
function tastPaaKnapp(mal: Element, key: string, repeat: boolean) {
  const e = trykk(mal, key, repeat);
  if (!e.defaultPrevented && mal instanceof HTMLButtonElement && (key === "Enter" || (key === " " && !repeat))) {
    act(() => mal.click());
  }
  return e;
}

describe("a held key never does more than its first press", () => {
  it("a repeated Enter in the field sends nothing and runs nothing", async () => {
    const { kjor, send } = tegn([A]);
    skriv("w fre");
    await act(async () => { trykk(felt(), "Enter", true); });
    expect(kjor).not.toHaveBeenCalled();
    skriv("hva nå");
    await act(async () => { trykk(felt(), "Enter", true); });
    expect(send).not.toHaveBeenCalled();
    await act(async () => { trykk(felt(), "Enter", false); });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("a repeated Enter or Space on ✕ is stopped", () => {
    tegn([A, B]);
    expect(trykk(knapp("Fjern Rad A"), "Enter", true).defaultPrevented).toBe(true);
    expect(trykk(knapp("Fjern Rad A"), " ", true).defaultPrevented).toBe(true);
    expect(trykk(knapp("Fjern Rad A"), "Enter", false).defaultPrevented).toBe(false);
  });

  it("a repeated Enter on «+N» is stopped", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-ctx-chip") ? 100 : this.classList.contains("cw-bar-ctx-more") ? 40 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-ctx") ? 260 : 0;
    });
    tegn([A, B, C]);
    const mer = vert.querySelector<HTMLButtonElement>(".cw-bar-ctx-more")!;
    expect(trykk(mer, "Enter", true).defaultPrevented).toBe(true);
    expect(trykk(mer, " ", true).defaultPrevented).toBe(true);
  });

  it("Enter held on ✕ with a command typed removes one chip and runs nothing", async () => {
    const { kjor, fjernet } = tegn([A, B, C]);
    skriv("w fre");
    knapp("Fjern Rad A").focus();
    for (let i = 0; i < 8; i++) {
      const mal = document.activeElement as Element;
      await act(async () => { tastPaaKnapp(mal, "Enter", i > 0); });
    }
    expect(fjernet).toEqual(["a"]);
    expect(kjor).not.toHaveBeenCalled();
  });

  it("Enter held on the last ✕: the focus goes to the field, and the next repeat runs nothing", async () => {
    const { kjor, fjernet } = tegn([A]);
    skriv("w fre");
    knapp("Fjern Rad A").focus();
    for (let i = 0; i < 6; i++) {
      const mal = document.activeElement as Element;
      await act(async () => { tastPaaKnapp(mal, "Enter", i > 0); });
    }
    expect(fjernet).toEqual(["a"]);
    expect(document.activeElement).toBe(felt());
    expect(kjor).not.toHaveBeenCalled();
  });
});

describe("erKontekstTast: the key for the app's own rows", () => {
  const e = (o: Partial<KeyboardEvent> & { target?: EventTarget | null } = {}) => ({
    key: "e", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false,
    target: document.body, ...o,
  });

  it("on a Mac only ⌘E, elsewhere only Ctrl+E (Ctrl+E is «end of line» on a Mac)", () => {
    expect(erKontekstTast(e({ metaKey: true }), true)).toBe(true);
    expect(erKontekstTast(e({ ctrlKey: true }), true)).toBe(false);
    expect(erKontekstTast(e({ ctrlKey: true }), false)).toBe(true);
    expect(erKontekstTast(e({ metaKey: true }), false)).toBe(false);
  });

  it("not a repeat, a composition, another key or an extra modifier", () => {
    expect(erKontekstTast(e({ metaKey: true, repeat: true }), true)).toBe(false);
    expect(erKontekstTast(e({ metaKey: true, isComposing: true }), true)).toBe(false);
    expect(erKontekstTast(e({ metaKey: true, key: "r" }), true)).toBe(false);
    expect(erKontekstTast(e({ metaKey: true, shiftKey: true }), true)).toBe(false);
    expect(erKontekstTast(e({ metaKey: true, altKey: true }), true)).toBe(false);
    expect(erKontekstTast(e({ metaKey: true, key: "E" }), true)).toBe(true);
  });

  it("not while another text field, a contenteditable or a rename has the focus", () => {
    const input = document.createElement("input");
    const redigerbar = document.createElement("div");
    redigerbar.setAttribute("contenteditable", "true");
    const tekstfelt = document.createElement("textarea");
    for (const mal of [input, redigerbar, tekstfelt]) {
      expect(erKontekstTast(e({ metaKey: true, target: mal }), true)).toBe(false);
    }
  });

  it("takes the real target from the composed path: a field inside a shadow root counts as a field", () => {
    const vert = document.createElement("div");
    const indre = document.createElement("input");
    const hendelse = { ...e({ metaKey: true, target: vert }), composedPath: () => [indre, vert] };
    expect(erKontekstTast(hendelse, true)).toBe(false);
  });

  it("a checkbox, a radio, a range or a button is not a text field: ⌘E works after a tick in a list", () => {
    for (const type of ["checkbox", "radio", "range", "button", "submit"]) {
      const input = document.createElement("input");
      input.type = type;
      expect(erKontekstTast(e({ metaKey: true, target: input }), true)).toBe(true);
    }
    expect(erKontekstTast(e({ metaKey: true, target: document.createElement("button") }), true)).toBe(true);
    const tekst = document.createElement("input");
    tekst.type = "search";
    expect(erKontekstTast(e({ metaKey: true, target: tekst }), true)).toBe(false);
    const alle = { ...e({ metaKey: true, target: document.createElement("div") }), composedPath: () => [tekst] };
    expect(erKontekstTast(alle, true)).toBe(false);
  });

  it("a keydown without `key` (browser autofill sends them) is not the key, and does not throw", () => {
    const utenTast = { ...e({ metaKey: true }), key: undefined } as unknown as Parameters<typeof erKontekstTast>[0];
    expect(erKontekstTast(utenTast, true)).toBe(false);
  });

  it("but in the bar's own field: the focus goes there after the first press and the next row must be addable", () => {
    const eget = document.createElement("textarea");
    eget.className = "cw-bar-field";
    expect(erKontekstTast(e({ metaKey: true, target: eget }), true)).toBe(true);
  });
});

describe("KontekstTast: the key shown follows the platform", () => {
  const plattform = (p: string) => vi.spyOn(Navigator.prototype, "platform", "get").mockReturnValue(p);
  const tekst = () => {
    const div = document.createElement("div");
    act(() => createRoot(div).render(<KontekstTast valgt={false} />));
    return div.querySelector("kbd")?.textContent;
  };

  it("says Ctrl+E on Windows and ⌘E on a Mac when the app gives no key", () => {
    plattform("Win32");
    expect(tekst()).toBe("Ctrl+E");
    plattform("MacIntel");
    expect(tekst()).toBe("⌘E");
  });

  it("renders the same on the server whatever the platform, so hydration finds no mismatch", () => {
    plattform("MacIntel");
    expect(renderToString(<KontekstTast valgt={false} />)).toContain("Ctrl+E");
  });

  it("a key the app gives wins", () => {
    plattform("MacIntel");
    expect(renderToString(<KontekstTast valgt={false} tast="F2" />)).toContain("F2");
  });
});

describe("two status regions: the capsule's and the chips'", () => {
  it("on a phone only one of them is in the page at a time, so they never speak over each other", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: !q.includes("reduced-motion"), media: q, addEventListener: () => {}, removeEventListener: () => {},
    }));
    const el = document.createElement("div");
    document.body.append(el);
    const r = createRoot(el);
    const tegnListe = (l: KontekstElement[]) => act(() => r.render(
      <AiBar tolkKommando={() => ({ slag: "tom" })} send={svar} kontekst={null} kontekstListe={l}
        onFjernKontekst={() => {}} />));
    const regioner = () => el.querySelectorAll('[role="status"]').length;
    tegnListe([A]);
    expect(el.querySelector(".cw-bar-pill")).not.toBeNull();       // the sheet is closed: the pill's region only
    expect(regioner()).toBe(1);
    tegnListe([A, B]);                                              // a change while closed is not spoken twice
    expect(regioner()).toBe(1);
    act(() => el.querySelector<HTMLButtonElement>(".cw-bar-pill")!.click());
    expect(el.querySelector(".cw-bar-sheet")).not.toBeNull();       // the sheet is open: the chips' region only
    expect(el.querySelector(".cw-bar-pill")).toBeNull();
    expect(regioner()).toBe(1);
    act(() => r.unmount());
    el.remove();
    vi.unstubAllGlobals();
  });
});

describe("a narrow composer: the chips' own row is for the inline bar only", () => {
  const smal = (telefon: boolean) => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: telefon && !q.includes("reduced-motion"), media: q, addEventListener: () => {}, removeEventListener: () => {},
    }));
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-composer") ? 300 : this.classList.contains("cw-bar-ctx") ? 200 : 0;
    });
    const el = document.createElement("div");
    document.body.append(el);
    const r = createRoot(el);
    act(() => r.render(<AiBar tolkKommando={() => ({ slag: "tom" })} send={svar} kontekst={null}
      kontekstListe={[A, B]} onFjernKontekst={() => {}} />));
    if (telefon) act(() => el.querySelector<HTMLButtonElement>(".cw-bar-pill")!.click());
    const mal = el.querySelector(".cw-bar-composer")?.hasAttribute("data-smal");
    act(() => r.unmount());
    el.remove();
    vi.unstubAllGlobals();
    return mal;
  };

  it("the inline bar marks it, the sheet does not (there the lower sheet's own limit on the chips holds)", () => {
    expect(smal(false)).toBe(true);
    expect(smal(true)).toBe(false);
  });
});

describe("smaller faults", () => {
  it("a label with $ or braces in it is written as it is", () => {
    tegn([{ id: "x", label: "Pris $& {n} $1" }]);
    expect(knapp("Fjern Pris").getAttribute("aria-label")).toBe("Fjern Pris $& {n} $1");
  });

  it("«+N» has the visible «+3» in its accessible name", () => {
    expect(STANDARD_TEKSTER.kontekstFlere.replace("{n}", "3")).toContain("+3");
  });

  it("«+N» does not take the focus from the field, so a keyboard stays up", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-ctx-chip") ? 100 : this.classList.contains("cw-bar-ctx-more") ? 40 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-ctx") ? 260 : 0;
    });
    tegn([A, B, C]);
    act(() => felt().focus());
    const ned = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    act(() => { vert.querySelector(".cw-bar-ctx-more")!.dispatchEvent(ned); });
    expect(ned.defaultPrevented).toBe(true);
  });

  it("two identical status messages in a row are both announced: same live region, a new text node in it", () => {
    tegn([]);
    const dom = (l: KontekstElement[]) => act(() => rot.render(<Liste l={l} />));
    function Liste({ l }: { l: KontekstElement[] }) {
      return <AiBar tolkKommando={() => ({ slag: "tom" })} send={svar} kontekst={null} kontekstListe={l}
        onFjernKontekst={() => {}} />;
    }
    dom([]);
    dom([A, B]);
    const forste = status();
    const forsteTekst = forste?.firstElementChild;
    expect(forste?.textContent).toBe("2 lagt til");
    dom([A, B, C, { id: "d", label: "Rad D" }]);
    expect(status()?.textContent).toBe("2 lagt til");
    // The live region itself stays (a region that arrives with its text in it is often missed); its text is new.
    expect(status()).toBe(forste);
    expect(status()?.getAttribute("role")).toBe("status");
    expect(status()?.firstElementChild).not.toBe(forsteTekst);
  });

  it("tolkKommando gets a copy of the list, as send does", () => {
    const sett: (readonly KontekstElement[] | undefined)[] = [];
    const liste = [A, B];
    tegn(liste, (tekst, _k, l) => { sett.push(l); return tekst ? { slag: "ai", tekst } : { slag: "tom" }; });
    expect(sett.at(-1)).toEqual(liste);
    expect(sett.at(-1)).not.toBe(liste);
  });

  it("the sent «+N» has the visible «+N» in its accessible name", () => {
    const traad = { turer: [{
      id: "t", sporsmal: "?", statuser: [], tekst: "", data: [], tilstand: "ferdig",
      kontekst: ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({ id, label: `Rad ${id}` })),
    }] } as never;
    act(() => rot.render(<AiBar tolkKommando={() => ({ slag: "tom" })} send={svar} kontekst={null} traad={traad}
      onTraadEndret={() => {}} />));
    const mer = vert.querySelector(".cw-bar-sent-more");
    expect(mer?.getAttribute("aria-label")).toContain("+2");
  });

  it("a bar with only kontekstChip keeps the 0.19.0 slot: the extra rules need a list", () => {
    const css = readFileSync(`${process.cwd()}/bar/bar.css`, "utf8");
    const regel = css.match(/\n\.cw-bar-chip-slot\s*\{([^}]*)\}/)![1]!;
    expect(regel).not.toMatch(/min-width|gap|align-items/);
  });

  it("the helper file header names a file that exists, and the file is a client module", () => {
    const k = readFileSync(`${process.cwd()}/bar/kontekst.ts`, "utf8");
    expect(k.startsWith('"use client";')).toBe(true);
    expect(k).not.toMatch(/Kontekst\.tsx/);
  });
});

describe("the contract test", () => {
  const spy = vi.fn<TolkKommando<null>>(() => ({ slag: "tom" }));
  barKontrakt({
    tolkKommando: spy, send: svar, kontekst: () => null,
    eksempler: {
      tolk: [{ tekst: "", slag: "tom" }, { tekst: "", slag: "tom", kontekstListe: [A] }],
      send: [{ tekst: "hei", historikk: [] }],
    },
  });
  afterAll(() => {
    // Only the example with a list passes a third argument.
    const lengder = spy.mock.calls.map((c) => c.length);
    expect(lengder.filter((n) => n === 2).length).toBeGreaterThan(0);
    expect(lengder.filter((n) => n === 3).length).toBeGreaterThan(0);
  });
});
