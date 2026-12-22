// @vitest-environment jsdom
// Context chips: the app gives a list and a remove callback, the bar draws one chip per item and never drops or adds
// one by itself. The app gets the full list with a command (third argument) and with a question (`kontekstListe`).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiBar, KontekstTast, STANDARD_TEKSTER, useKontekstRad,
  type AiBarProps, type BarTraad, type KontekstElement, type Send, type TolkKommando,
} from "../bar";
import { velgSynlige } from "../bar/kontekst";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type K = { side: string };
const KONTEKST: K = { side: "test" };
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const svar: Send<K> = async function* () {
  yield { type: "tekst", delta: "Hei" };
  yield { type: "ferdig", id: "s1" };
};

function tegn(ekstra: Partial<AiBarProps<K>> = {}, send: Send<K> = svar) {
  const kjor = vi.fn(async () => ({ ok: true as const, melding: "Kjørt" }));
  const tolk = vi.fn<TolkKommando<K>>((tekst) => {
    const t = tekst.trim();
    if (!t) return { slag: "tom" };
    if (t.startsWith("w")) return { slag: "grep", beskrivelse: "Venter på", kjor };
    return { slag: "ai", tekst: t };
  });
  const sendSpy = vi.fn(send);
  const el = (p: Partial<AiBarProps<K>>) => <AiBar tolkKommando={tolk} send={sendSpy} kontekst={KONTEKST} {...p} />;
  act(() => rot.render(el(ekstra)));
  return { kjor, tolk, send: sendSpy, tegnPaNytt: (p: Partial<AiBarProps<K>>) => act(() => rot.render(el(p))) };
}

const felt = () => vert.querySelector("textarea") as HTMLTextAreaElement;
const brikker = () => [...vert.querySelectorAll<HTMLElement>(".cw-bar-ctx-chip")];
const synlige = () => brikker().filter((b) => !b.hidden);
const navn = (liste: HTMLElement[]) => liste.map((b) => b.querySelector(".cw-bar-ctx-label")?.textContent);
const fjernKnapp = (label: string) => vert.querySelector<HTMLButtonElement>(`button[aria-label="Fjern ${label}"]`);
const merKnapp = () => vert.querySelector<HTMLButtonElement>(".cw-bar-ctx-more");
/** The «+N» button, or null while its row is hidden (nothing is folded). */
const mer = () => { const m = merKnapp(); return m && !m.closest("[hidden]") ? m : null; };
const lukkKnapp = () => vert.querySelector<HTMLButtonElement>(".cw-bar-ctx-close");
const melding = () => vert.querySelector(".cw-bar-sr")?.textContent ?? "";

function skriv(tekst: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), tekst);
    felt().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function tast(key: string, valg: KeyboardEventInit = {}) {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...valg });
  act(() => { felt().dispatchEvent(e); });
  return e;
}

async function enter() {
  await act(async () => {
    felt().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}

/** jsdom has no layout: every chip is 100 px wide and the chip row 250 px, so two fit with «+N» reserved. */
function medBredde(rad: number, brikke: number) {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("cw-bar-ctx-chip")) return brikke;
    if (this.classList.contains("cw-bar-ctx-more")) return 40;
    return 0;
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("cw-bar-ctx") ? rad : 0;
  });
}

describe("context chips: drawing and removing", () => {
  it("draws one chip per item with a remove button named after it", () => {
    tegn({ kontekstListe: [A, B], onFjernKontekst: vi.fn() });
    expect(navn(brikker())).toEqual(["Rad A", "Rad B"]);
    expect(fjernKnapp("Rad A")).not.toBeNull();
    expect(fjernKnapp("Rad B")).not.toBeNull();
    const liste = vert.querySelector(".cw-bar-ctx");
    expect(liste?.getAttribute("role")).toBe("list");
    expect(liste?.getAttribute("aria-label")).toBe(STANDARD_TEKSTER.kontekstTittel);
  });

  it("✕ tells the app and keeps the chip until the app changes the list", () => {
    const fjern = vi.fn();
    tegn({ kontekstListe: [A, B], onFjernKontekst: fjern });
    act(() => fjernKnapp("Rad A")?.click());
    expect(fjern).toHaveBeenCalledWith("a");
    expect(navn(brikker())).toEqual(["Rad A", "Rad B"]);
  });

  it("the app can set, add and remove chips from outside", () => {
    const { tegnPaNytt } = tegn({ kontekstListe: [A], onFjernKontekst: vi.fn() });
    tegnPaNytt({ kontekstListe: [A, B, C], onFjernKontekst: vi.fn() });
    expect(navn(brikker())).toEqual(["Rad A", "Rad B", "Rad C"]);
    tegnPaNytt({ kontekstListe: [B], onFjernKontekst: vi.fn() });
    expect(navn(brikker())).toEqual(["Rad B"]);
    tegnPaNytt({ kontekstListe: [], onFjernKontekst: vi.fn() });
    expect(brikker()).toEqual([]);
    expect(vert.querySelector(".cw-bar-ctx")).toBeNull();
  });

  it("without onFjernKontekst the chips are read-only: no ✕ and Backspace does nothing", () => {
    tegn({ kontekstListe: [A] });
    expect(vert.querySelector(".cw-bar-ctx-x")).toBeNull();
    expect(tast("Backspace").defaultPrevented).toBe(false);
  });

  it("kontekstChip still works, alone and with the list", () => {
    tegn({ kontekstChip: <span className="cw-bar-chip">TSK-1</span> });
    expect(vert.querySelector(".cw-bar-chip-slot")?.textContent).toBe("TSK-1");
    tegn({ kontekstChip: <span className="cw-bar-chip">TSK-1</span>, kontekstListe: [A] });
    expect(vert.querySelector(".cw-bar-chip-slot")?.textContent).toContain("TSK-1");
    expect(navn(brikker())).toEqual(["Rad A"]);
  });

  it("an app that gives neither prop gets the bar as before", () => {
    tegn();
    expect(vert.querySelector(".cw-bar-ctx")).toBeNull();
    expect(vert.querySelector(".cw-bar-chip-slot")).toBeNull();
  });

  it("two items with the same id both draw", () => {
    tegn({ kontekstListe: [A, A], onFjernKontekst: vi.fn() });
    expect(brikker()).toHaveLength(2);
  });
});

describe("context chips: Backspace in an empty field", () => {
  it("removes the last chip through the app", () => {
    const fjern = vi.fn();
    tegn({ kontekstListe: [A, B], onFjernKontekst: fjern });
    const e = tast("Backspace");
    expect(fjern).toHaveBeenCalledTimes(1);
    expect(fjern).toHaveBeenCalledWith("b");
    expect(e.defaultPrevented).toBe(true);
  });

  it.each([
    ["text in the field", () => skriv("hei"), {}],
    ["a held key", () => undefined, { repeat: true }],
    ["a modifier", () => undefined, { altKey: true }],
    ["a composition", () => undefined, { isComposing: true }],
  ])("does nothing with %s", (_hva, forbered, valg) => {
    const fjern = vi.fn();
    tegn({ kontekstListe: [A], onFjernKontekst: fjern });
    forbered();
    tast("Backspace", valg);
    expect(fjern).not.toHaveBeenCalled();
  });

  it("does nothing when there is no chip", () => {
    const fjern = vi.fn();
    tegn({ kontekstListe: [], onFjernKontekst: fjern });
    expect(tast("Backspace").defaultPrevented).toBe(false);
    expect(fjern).not.toHaveBeenCalled();
  });
});

describe("context chips: the flash", () => {
  it("a chip added later flashes once; the first render and the old ones do not", () => {
    vi.useFakeTimers();
    const { tegnPaNytt } = tegn({ kontekstListe: [A], onFjernKontekst: vi.fn() });
    expect(brikker().some((b) => b.hasAttribute("data-ny"))).toBe(false);
    tegnPaNytt({ kontekstListe: [A, B], onFjernKontekst: vi.fn() });
    expect(brikker().map((b) => b.hasAttribute("data-ny"))).toEqual([false, true]);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(brikker().some((b) => b.hasAttribute("data-ny"))).toBe(false);
  });

  it("a chip removed and added again flashes again", () => {
    vi.useFakeTimers();
    const { tegnPaNytt } = tegn({ kontekstListe: [A, B], onFjernKontekst: vi.fn() });
    tegnPaNytt({ kontekstListe: [A], onFjernKontekst: vi.fn() });
    tegnPaNytt({ kontekstListe: [A, B], onFjernKontekst: vi.fn() });
    expect(brikker()[1]?.hasAttribute("data-ny")).toBe(true);
  });
});

describe("context chips: more than fit", () => {
  const fem = ["a", "b", "c", "d", "e"].map((id) => ({ id, label: `Rad ${id.toUpperCase()}` }));

  it("folds the rest into «+N», which opens them", () => {
    medBredde(260, 100);
    tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    expect(navn(synlige())).toEqual(["Rad A", "Rad B"]);
    expect(mer()?.textContent).toBe("+3");
    expect(mer()?.getAttribute("aria-expanded")).toBe("false");
    expect(mer()?.getAttribute("aria-label")).toBe("+3, vis 3 til");
    act(() => mer()?.click());
    expect(navn(synlige())).toEqual(["Rad A", "Rad B", "Rad C", "Rad D", "Rad E"]);
    expect(mer()).toBeNull();
    expect(lukkKnapp()?.getAttribute("aria-expanded")).toBe("true");
    expect(lukkKnapp()?.getAttribute("aria-label")).toBe("Vis færre, 5 totalt");
    act(() => lukkKnapp()?.click());
    expect(synlige()).toHaveLength(2);
  });

  it("the collapse button stands outside the scrolling box, so a scroll never takes it away", () => {
    medBredde(260, 100);
    tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    expect(lukkKnapp()).toBeNull();
    act(() => mer()?.click());
    const knapp = lukkKnapp();
    expect(knapp).not.toBeNull();
    expect(knapp?.closest(".cw-bar-ctx")).toBeNull();
    expect(knapp?.textContent).toContain("5");
  });

  it("a held Enter follows the focus: the repeats on the arrow, and on «+N» again, do not toggle", () => {
    medBredde(260, 100);
    tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    const holdt = () => {
      const e = new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true });
      act(() => { document.activeElement?.dispatchEvent(e); });
      return e.defaultPrevented;
    };
    act(() => mer()?.focus());
    act(() => mer()?.click());                        // the first press: the focus is now on the arrow
    expect(document.activeElement).toBe(lukkKnapp());
    expect(holdt()).toBe(true);                       // the repeat lands on the arrow
    expect(lukkKnapp()).not.toBeNull();
    act(() => lukkKnapp()?.click());                  // a new press closes; the focus is back on «+N»
    expect(document.activeElement).toBe(mer());
    expect(holdt()).toBe(true);
    expect(lukkKnapp()).toBeNull();
  });

  it("closing never drops the focus: «+N» when it shows, else the field", () => {
    const tre = fem.slice(0, 3);
    // Opened the row is wide (all three fit, no «+N»); closed it is narrow (two fit, «+N» stands).
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-ctx-chip") ? 100 : this.classList.contains("cw-bar-ctx-more") ? 40 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-ctx") ? (this.hasAttribute("data-apen") ? 600 : 260) : 0;
    });
    // A browser leaves the focus on the body when it is given to something hidden: jsdom does not, so watch the call.
    const tilSkjult: string[] = [];
    const ekte = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (this: HTMLElement, o?: FocusOptions) {
      if (this.closest("[hidden]")) tilSkjult.push(this.className);
      ekte.call(this, o);
    });
    tegn({ kontekstListe: tre, onFjernKontekst: vi.fn() });
    act(() => mer()?.focus());
    act(() => mer()?.click());
    expect(document.activeElement).toBe(lukkKnapp());
    act(() => lukkKnapp()?.click());
    expect(tilSkjult).toEqual([]);
    expect(mer()).not.toBeNull();
    expect(document.activeElement).toBe(mer());
  });

  it("the list closing by itself with the focus on the arrow gives the focus to the field, not the body", () => {
    medBredde(260, 100);
    const { tegnPaNytt } = tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    act(() => mer()?.focus());
    act(() => mer()?.click());
    expect(document.activeElement).toBe(lukkKnapp());
    tegnPaNytt({ kontekstListe: fem.slice(0, 1), onFjernKontekst: vi.fn() });
    expect(lukkKnapp()).toBeNull();
    expect(document.activeElement).toBe(felt());
  });

  it("closing with no «+N» to go to puts the focus in the field", () => {
    medBredde(260, 100);
    const { tegnPaNytt } = tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    act(() => mer()?.focus());
    act(() => mer()?.click());
    tegnPaNytt({ kontekstListe: fem.slice(0, 2), onFjernKontekst: vi.fn() });
    act(() => lukkKnapp()?.focus());
    act(() => lukkKnapp()?.click());
    expect(mer()).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("the focus follows the toggle: «+N» to the arrow and back, when the button had it", () => {
    medBredde(260, 100);
    tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    act(() => mer()?.focus());
    act(() => mer()?.click());
    expect(document.activeElement).toBe(lukkKnapp());
    act(() => lukkKnapp()?.click());
    expect(document.activeElement).toBe(mer());
  });

  it("shows no «+N» when all fit, and keeps the first chip even in a narrow row", () => {
    medBredde(400, 100);
    tegn({ kontekstListe: fem.slice(0, 3), onFjernKontekst: vi.fn() });
    expect(mer()).toBeNull();
    expect(synlige()).toHaveLength(3);
    medBredde(60, 100);
    tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    expect(synlige()).toHaveLength(1);
    expect(mer()?.textContent).toBe("+4");
  });

  it("a folded chip is out of the tab order and the reading order", () => {
    medBredde(260, 100);
    tegn({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    expect(brikker()[4]?.hidden).toBe(true);
  });

  it("the «+N» flashes when the chip that was added is folded", () => {
    vi.useFakeTimers();
    medBredde(260, 100);
    const { tegnPaNytt } = tegn({ kontekstListe: fem.slice(0, 2), onFjernKontekst: vi.fn() });
    tegnPaNytt({ kontekstListe: fem, onFjernKontekst: vi.fn() });
    expect(mer()?.hasAttribute("data-ny")).toBe(true);
  });

  it("velgSynlige: first chip always, room kept for «+N» only when something is folded", () => {
    expect(velgSynlige([100, 100, 100], 400, 40, 6)).toBe(3);
    expect(velgSynlige([100, 100, 100], 260, 40, 6)).toBe(2);
    expect(velgSynlige([100, 100, 100], 250, 40, 6)).toBe(1);
    expect(velgSynlige([100, 100, 100], 100, 40, 6)).toBe(1);
    expect(velgSynlige([100], 10, 40, 6)).toBe(1);
    expect(velgSynlige([], 300, 40, 6)).toBe(0);
    expect(velgSynlige([100, 100], 0, 40, 6)).toBe(2);
  });
});

describe("context chips: focus after a removal", () => {
  /** The app removes what the bar asks for. */
  function Styrt({ start }: { start: KontekstElement[] }) {
    const [liste, settListe] = useState(start);
    return (
      <AiBar tolkKommando={() => ({ slag: "tom" })} send={svar} kontekst={KONTEKST} kontekstListe={liste}
        onFjernKontekst={(id) => settListe((l) => l.filter((x) => x.id !== id))} />
    );
  }

  it("goes to the next chip's ✕, then the one before, then the field", () => {
    act(() => rot.render(<Styrt start={[A, B, C]} />));
    act(() => fjernKnapp("Rad B")?.click());
    expect(document.activeElement).toBe(fjernKnapp("Rad C"));
    act(() => fjernKnapp("Rad C")?.click());
    expect(document.activeElement).toBe(fjernKnapp("Rad A"));
    act(() => fjernKnapp("Rad A")?.click());
    expect(document.activeElement).toBe(felt());
  });

  it("a slow removal does not pull the focus from a field the user went to meanwhile", () => {
    let fjern: (id: string) => void = () => {};
    function Treg({ liste }: { liste: KontekstElement[] }) {
      const [l, settL] = useState(liste);
      fjern = (id) => settL((x) => x.filter((k) => k.id !== id));
      return (
        <>
          <input id="annet" />
          <AiBar tolkKommando={() => ({ slag: "tom" })} send={svar} kontekst={KONTEKST} kontekstListe={l}
            onFjernKontekst={() => {}} />
        </>
      );
    }
    act(() => rot.render(<Treg liste={[A, B, C]} />));
    act(() => fjernKnapp("Rad B")?.click());           // the app says yes later, not now
    const annet = vert.querySelector<HTMLInputElement>("#annet")!;
    act(() => annet.focus());                         // the user goes on to another field
    act(() => fjern("b"));                            // and the chip goes after all
    expect(document.activeElement).toBe(annet);
  });

  it("a slow removal of the LAST chip does not pull the focus either (the list is gone by then)", () => {
    let fjern: (id: string) => void = () => {};
    function Treg() {
      const [l, settL] = useState([A]);
      fjern = (id) => settL((x) => x.filter((k) => k.id !== id));
      return (
        <>
          <input id="annet" />
          <AiBar tolkKommando={() => ({ slag: "tom" })} send={svar} kontekst={KONTEKST} kontekstListe={l}
            onFjernKontekst={() => {}} />
        </>
      );
    }
    act(() => rot.render(<Treg />));
    act(() => fjernKnapp("Rad A")?.click());
    const annet = vert.querySelector<HTMLInputElement>("#annet")!;
    act(() => annet.focus());
    act(() => fjern("a"));
    expect(vert.querySelector(".cw-bar-ctx")).toBeNull();
    expect(document.activeElement).toBe(annet);
  });

  it("a neighbour that takes the focus and then folds into «+N» hands it to «+N», not the body", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains("cw-bar-ctx-chip")) return this.textContent?.includes("LANG") ? 400 : 30;
      return this.classList.contains("cw-bar-ctx-more") ? 40 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cw-bar-ctx") ? 260 : 0;
    });
    const lang = { id: "l", label: "LANG navn" };
    act(() => rot.render(<Styrt start={[{ id: "a", label: "Aa" }, { id: "b", label: "Bb" }, lang,
      { id: "d", label: "Dd" }]} />));
    expect(navn(synlige())).toEqual(["Aa", "Bb"]);
    act(() => fjernKnapp("Bb")?.focus());
    act(() => fjernKnapp("Bb")?.click());
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(mer());
  });

  it("after a touch it does not raise the keyboard: the composer takes the focus, not the field", () => {
    act(() => rot.render(<Styrt start={[A]} />));
    const x = fjernKnapp("Rad A");
    act(() => { x?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })); });
    act(() => x?.click());
    expect(document.activeElement).not.toBe(felt());
    expect(document.activeElement).toBe(vert.querySelector(".cw-bar-composer"));
  });

  it("a field that has the focus keeps it, so a keyboard stays up while a chip goes", () => {
    act(() => rot.render(<Styrt start={[A, B]} />));
    act(() => felt().focus());
    const x = fjernKnapp("Rad A");
    const ned = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    act(() => { x?.dispatchEvent(ned); });
    expect(ned.defaultPrevented).toBe(true);
    act(() => x?.click());
    expect(navn(brikker())).toEqual(["Rad B"]);
    expect(document.activeElement).toBe(felt());
  });

  it("Backspace keeps the focus in the field", () => {
    act(() => rot.render(<Styrt start={[A, B]} />));
    act(() => felt().focus());
    tast("Backspace");
    expect(navn(brikker())).toEqual(["Rad A"]);
    expect(document.activeElement).toBe(felt());
  });
});

describe("context chips: screen readers", () => {
  it("says what was added and removed, not on the first render", () => {
    const { tegnPaNytt } = tegn({ kontekstListe: [A], onFjernKontekst: vi.fn() });
    expect(melding()).toBe("");
    tegnPaNytt({ kontekstListe: [A, B], onFjernKontekst: vi.fn() });
    expect(melding()).toBe("Lagt til Rad B");
    tegnPaNytt({ kontekstListe: [B], onFjernKontekst: vi.fn() });
    expect(melding()).toBe("Fjernet Rad A");
    tegnPaNytt({ kontekstListe: [A, B, C], onFjernKontekst: vi.fn() });
    expect(melding()).toBe("2 lagt til");
    expect(vert.querySelector(".cw-bar-sr")?.getAttribute("role")).toBe("status");
  });

  it("uses the app's texts, with {label} and {n} filled in", () => {
    tegn({
      kontekstListe: [A], onFjernKontekst: vi.fn(),
      tekster: { kontekstFjern: "Remove {label}", kontekstTittel: "Context" },
    });
    expect(fjernKnapp("Rad A")).toBeNull();
    expect(vert.querySelector('button[aria-label="Remove Rad A"]')).not.toBeNull();
    expect(vert.querySelector(".cw-bar-ctx")?.getAttribute("aria-label")).toBe("Context");
  });

  it("a long title keeps its full text for the pointer and the reader", () => {
    const lang = "x".repeat(200);
    tegn({ kontekstListe: [{ id: "l", label: lang }], onFjernKontekst: vi.fn() });
    expect(vert.querySelector(".cw-bar-ctx-label")?.textContent).toBe(lang);
    expect(brikker()[0]?.getAttribute("title")).toBe(lang);
  });
});

describe("context chips: command and question", () => {
  it("tolkKommando gets the full list as its third argument", () => {
    const { tolk } = tegn({ kontekstListe: [A, B] });
    skriv("w fre");
    expect(tolk).toHaveBeenLastCalledWith("w fre", KONTEKST, [A, B]);
  });

  it("a command that ignores the third argument still works", async () => {
    const { kjor } = tegn({ kontekstListe: [A] });
    skriv("w fre");
    await enter();
    expect(kjor).toHaveBeenCalledTimes(1);
  });

  it("send gets the full list, and the turn keeps it", async () => {
    const lagret: BarTraad[] = [];
    const { send } = tegn({ kontekstListe: [A, B], onTraadEndret: (t) => lagret.push(t), traad: { turer: [] } });
    skriv("hva haster?");
    await enter();
    expect(send.mock.calls[0]?.[0]).toEqual({ tekst: "hva haster?", historikk: [], kontekstListe: [A, B] });
    expect(lagret.at(-1)?.turer[0]?.kontekst).toEqual([A, B]);
  });

  it("a question without chips has no list on the turn and an empty one to send", async () => {
    const lagret: BarTraad[] = [];
    const { send } = tegn({ kontekstListe: [], onTraadEndret: (t) => lagret.push(t), traad: { turer: [] } });
    skriv("hva haster?");
    await enter();
    expect(send.mock.calls[0]?.[0]).toEqual({ tekst: "hva haster?", historikk: [], kontekstListe: [] });
    expect(lagret.at(-1)?.turer[0]).not.toHaveProperty("kontekst");
  });

  it("an app that gives no list sees the calls it saw before: two arguments, and no field on the message", async () => {
    const { tolk, send } = tegn();
    skriv("hva haster?");
    await enter();
    expect(tolk).toHaveBeenLastCalledWith("", KONTEKST);
    expect(tolk.mock.calls.every((c) => (c as unknown[]).length === 2)).toBe(true);
    expect(send.mock.calls[0]?.[0]).toEqual({ tekst: "hva haster?", historikk: [] });
    expect(send.mock.calls[0]?.[0]).not.toHaveProperty("kontekstListe");
  });

  it("the thread shows the chips the question had, also after the chips change", async () => {
    const { tegnPaNytt } = tegn({ kontekstListe: [A, B], onFjernKontekst: vi.fn() });
    skriv("hva haster?");
    await enter();
    tegnPaNytt({ kontekstListe: [C], onFjernKontekst: vi.fn() });
    const sendt = [...vert.querySelectorAll(".cw-bar-sent-chip")].map((e) => e.textContent);
    expect(sendt).toEqual(["Rad A", "Rad B"]);
    expect(vert.querySelector(".cw-bar-sent-ctx")?.getAttribute("aria-label")).toBe(STANDARD_TEKSTER.kontekstTittel);
    expect(vert.querySelector(".cw-bar-sent-ctx button")).toBeNull();
  });

  it("a long list in the thread folds after six, and names the rest", async () => {
    const mange = Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, label: `Rad ${i}` }));
    tegn({ kontekstListe: mange });
    skriv("hva haster?");
    await enter();
    expect(vert.querySelectorAll(".cw-bar-sent-chip")).toHaveLength(6);
    const rest = vert.querySelector(".cw-bar-sent-more");
    expect(rest?.textContent).toBe("+3");
    expect(rest?.getAttribute("title")).toBe("Rad 6, Rad 7, Rad 8");
  });

  it("a retry sends the list the question had, not today's", async () => {
    let n = 0;
    const feilForst: Send<K> = async function* () {
      n += 1;
      yield n === 1 ? { type: "feil", melding: "nei" } : { type: "ferdig" };
    };
    const { send, tegnPaNytt } = tegn({ kontekstListe: [A] }, feilForst);
    skriv("hva haster?");
    await enter();
    tegnPaNytt({ kontekstListe: [B, C] });
    await act(async () => vert.querySelector<HTMLButtonElement>(".cw-bar-error button")?.click());
    expect(send.mock.calls[1]?.[0].kontekstListe).toEqual([A]);
  });

  it("a new conversation keeps the chips and each turn keeps its own", async () => {
    const lagret = new Map<string, BarTraad>();
    const { tegnPaNytt } = tegn({
      kontekstListe: [A], traad: { id: "t1", turer: [] }, onTraadEndret: (t) => lagret.set(t.id ?? "", t),
    });
    skriv("første");
    await enter();
    tegnPaNytt({
      kontekstListe: [A, B], traad: { id: "t2", turer: [] }, onTraadEndret: (t) => lagret.set(t.id ?? "", t),
    });
    expect(navn(brikker())).toEqual(["Rad A", "Rad B"]);
    skriv("andre");
    await enter();
    expect(lagret.get("t1")?.turer[0]?.kontekst).toEqual([A]);
    expect(lagret.get("t2")?.turer[0]?.kontekst).toEqual([A, B]);
  });

  it("chips can change while an answer runs, and the running turn keeps what it was sent with", async () => {
    let slipp = () => {};
    const treg: Send<K> = async function* () {
      yield { type: "status", tekst: "Leser" };
      await new Promise<void>((ok) => { slipp = ok; });
      yield { type: "ferdig" };
    };
    const lagret: BarTraad[] = [];
    const { send, tegnPaNytt } = tegn(
      { kontekstListe: [A], onTraadEndret: (t) => lagret.push(t), traad: { turer: [] } }, treg,
    );
    skriv("hva haster?");
    await enter();
    tegnPaNytt({ kontekstListe: [A, B], onFjernKontekst: vi.fn(), traad: lagret.at(-1) ?? { turer: [] },
      onTraadEndret: (t) => lagret.push(t) });
    expect(navn(brikker())).toEqual(["Rad A", "Rad B"]);
    expect(send.mock.calls[0]?.[0].kontekstListe).toEqual([A]);
    expect(lagret.at(-1)?.turer[0]?.kontekst).toEqual([A]);
    await act(async () => slipp());
  });

  it("the turn's list is a copy: changing the app's array afterwards does not change it", async () => {
    const lagret: BarTraad[] = [];
    const liste = [{ id: "a", label: "Rad A" }];
    tegn({ kontekstListe: liste, onTraadEndret: (t) => lagret.push(t), traad: { turer: [] } });
    skriv("hva haster?");
    await enter();
    liste[0] = { id: "z", label: "Annet" };
    expect(lagret.at(-1)?.turer[0]?.kontekst).toEqual([A]);
  });
});

describe("the row hint", () => {
  function Rad({ liste, id }: { liste: KontekstElement[]; id: string }) {
    const rad = useKontekstRad(liste);
    return <div data-testid={id} {...rad(id)}><KontekstTast valgt={rad(id)["data-valgt"] === "true"} /></div>;
  }

  it("gives a row its mark, whether it is chosen, and its flash", () => {
    vi.useFakeTimers();
    act(() => rot.render(<Rad liste={[A]} id="a" />));
    const rad = () => vert.querySelector<HTMLElement>('[data-testid="a"]');
    expect(rad()?.hasAttribute("data-cw-rad")).toBe(true);
    expect(rad()?.getAttribute("data-valgt")).toBe("true");
    expect(rad()?.hasAttribute("data-blink")).toBe(false);
    act(() => rot.render(<Rad liste={[]} id="a" />));
    expect(rad()?.hasAttribute("data-valgt")).toBe(false);
    act(() => rot.render(<Rad liste={[A]} id="a" />));
    expect(rad()?.hasAttribute("data-blink")).toBe(true);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(rad()?.hasAttribute("data-blink")).toBe(false);
  });

  it("KontekstTast draws the key text, hidden from readers, and «fjern» only for a chosen row", () => {
    act(() => rot.render(<><KontekstTast valgt={false} tast="⌘E" /><KontekstTast valgt tast="Ctrl E" /></>));
    const tegnede = [...vert.querySelectorAll(".cw-bar-rad-tast")];
    expect(tegnede.map((e) => e.textContent?.trim())).toEqual(["⌘E", "Ctrl E fjern"]);
    expect(tegnede.every((e) => e.getAttribute("aria-hidden") === "true")).toBe(true);
  });
});

describe("the stylesheet for chips", () => {
  const css = readFileSync(`${process.cwd()}/bar/bar.css`, "utf8");
  const redusert = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));

  it("stops every chip animation with prefers-reduced-motion, and keeps a still mark instead", () => {
    expect(redusert).toContain(".cw-bar-ctx-chip[data-ny]");
    expect(redusert).toContain("[data-cw-rad][data-blink]");
    expect(redusert).toMatch(/animation:\s*none/);
  });

  it("gives the ✕ a hit area of at least 36px in the sheet, where a finger presses", () => {
    expect(css).toMatch(/\.cw-bar-sheet-foot \.cw-bar-ctx-x[^{]*\{[^}]*min-(width|height):\s*36px/);
  });

  it("keeps the field usable: a minimum width, so chips never squeeze it to nothing", () => {
    const medBrikker = /\.cw-bar-composer:has\(\.cw-bar-ctx\) \.cw-bar-field-slot\s*\{[^}]*min-width:\s*\d+(px|rem|ch)/;
    expect(css).toMatch(medBrikker);
    expect(css).toMatch(/\.cw-bar-field-slot\s*\{[^}]*min-width:\s*0/);
  });
});
