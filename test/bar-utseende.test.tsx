// @vitest-environment jsdom
// The bar's looks an app chooses (docs/bar-contract.md § Looks an app chooses). Each is off by default: a bar without them
// has the same markup as before 0.32.0. What needs a layout is measured in demo/utseende-probe.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, type AiBarHandle, type AiBarProps, type BarTraad, type Send, type TolkKommando } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type K = { side: string };
let rot: Root;
let vert: HTMLDivElement;

const bredde = (telefon: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({
  matches: query.includes("reduced-motion") ? true : telefon, media: query,
  addEventListener: () => {}, removeEventListener: () => {},
}));

beforeEach(() => {
  bredde(true);
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});

afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const tolk: TolkKommando<K> = (tekst) => (tekst.trim() ? { slag: "ai", tekst: tekst.trim() } : { slag: "tom" });

function oppsett(ekstra: Partial<AiBarProps<K>> = {}) {
  const ref = createRef<AiBarHandle>();
  const send = vi.fn<Send<K>>(async function* () { yield { type: "ferdig" }; });
  const tegn = (mer: Partial<AiBarProps<K>> = {}) => act(() => rot.render(
    <AiBar tolkKommando={tolk} send={send} kontekst={{ side: "test" }} ref={ref} {...ekstra} {...mer} />,
  ));
  tegn();
  return { ref, send, tegn };
}

const en = <T extends Element = HTMLElement>(css: string) => vert.querySelector<T>(css);
const felt = () => en<HTMLTextAreaElement>("textarea.cw-bar-field")!;
const apne = (ref: { current: AiBarHandle | null }) => act(async () => ref.current!.apne());
const enter = (init: KeyboardEventInit = {}) => act(async () => {
  felt().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init }));
});
const EN_TUR: BarTraad = {
  id: "a", turer: [{ id: "1", sporsmal: "Hei?", statuser: [], tekst: "Hei.", data: [], tilstand: "ferdig" }],
};

describe("without the options", () => {
  it("the bar has none of their marks, on the phone and on a computer", async () => {
    const { ref } = oppsett({ feltVerktoy: <button type="button">mic</button> });
    const merker = "[data-ark-felt], [data-bevegelse], [data-skjul-tom-send], [data-opptak], [data-rom], .cw-bar-over";
    expect(en(merker)).toBeNull();
    expect(en(".cw-bar-pill-shell")!.hasAttribute("style")).toBe(false);
    await apne(ref);
    expect(en(merker)).toBeNull();
    expect(en(".cw-bar-sheet-foot")!.hasAttribute("style")).toBe(false);
    expect(en(".cw-bar-composer")!.hasAttribute("style")).toBe(false);
    expect(vert.querySelectorAll(".cw-bar-tool-slot")).toHaveLength(1);
    const b = en<HTMLButtonElement>(".cw-bar-sheet-head button")!;
    act(() => { b.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(b.hasAttribute("data-trykt")).toBe(false);
  });
});

describe("the sheet", () => {
  it("arkFelt marks the bar and gives the field the app's corner and shadow", async () => {
    const { ref } = oppsett({ arkFelt: { radius: "var(--r)", skygge: "var(--s)" } });
    await apne(ref);
    expect(en(".cw-bar")!.hasAttribute("data-ark-felt")).toBe(true);
    const stil = en(".cw-bar-composer")!.getAttribute("style") ?? "";
    expect(stil).toContain("var(--r)");
    expect(stil).toContain("var(--s)");
  });

  it("arkFelt leaves the field on a computer alone", () => {
    bredde(false);
    oppsett({ arkFelt: { radius: "var(--r)" } });
    expect(en(".cw-bar-composer")!.hasAttribute("style")).toBe(false);
  });

  it("feltStart stands first in the field, feltVerktoy after it", async () => {
    const { ref } = oppsett({
      feltStart: <button type="button" id="pluss">+</button>, feltVerktoy: <button type="button" id="mic">m</button>,
    });
    await apne(ref);
    const rekke = [...en(".cw-bar-composer")!.querySelectorAll("#pluss, textarea, #mic, .cw-bar-send")];
    expect(rekke.map((e) => e.id || e.tagName)).toEqual(["pluss", "TEXTAREA", "mic", "BUTTON"]);
  });

  it("arkTom stands in the sheet until something is asked, in place of the start chips", async () => {
    const { ref, tegn } = oppsett({ arkTom: <p id="tom">Hei</p>, startforslag: ["w fre"] });
    expect(en("#tom")).toBeNull();
    await apne(ref);
    expect(en(".cw-bar-sheet-body #tom")).not.toBeNull();
    expect(en(".cw-bar-start")).toBeNull();
    tegn({ traad: EN_TUR, onTraadEndret: () => {} });
    expect(en("#tom")).toBeNull();
    expect(en(".cw-bar-thread")).not.toBeNull();
  });

  it("arkBunn is the space under the field", async () => {
    const { ref } = oppsett({ arkBunn: "24px" });
    await apne(ref);
    expect(en(".cw-bar-sheet-foot")!.style.paddingBottom).toBe("24px");
  });
});

describe("skjulTomSend", () => {
  it.each([true, false])("marks the field, and Send stays disabled until there is text (phone: %s)", async (telefon) => {
    bredde(telefon);
    const { ref } = oppsett({ skjulTomSend: true });
    await apne(ref);
    expect(en(".cw-bar-composer")!.hasAttribute("data-skjul-tom-send")).toBe(true);
    expect(en<HTMLButtonElement>(".cw-bar-send")!.disabled).toBe(true);
    act(() => ref.current!.settTekst("hei"));
    expect(en<HTMLButtonElement>(".cw-bar-send")!.disabled).toBe(false);
  });
});

describe("opptak", () => {
  const OPPTAK = { tekst: <span id="ord">ring Eirik</span>, rad: <button type="button" id="stopp">■</button> };

  it("shows the spoken words over the field and the app's row, and hides the other tools without unmounting them", () => {
    bredde(false);
    const { tegn, ref } = oppsett({
      feltStart: <button type="button" id="pluss">+</button>, feltVerktoy: <button type="button" id="mic">m</button>,
    });
    const mic = en("#mic");
    act(() => ref.current!.settTekst("ring Eirik"));
    tegn({ opptak: OPPTAK });
    expect(en(".cw-bar-composer")!.hasAttribute("data-opptak")).toBe(true);
    expect(en(".cw-bar-over #ord")).not.toBeNull();
    expect(en(".cw-bar-over")!.getAttribute("aria-hidden")).toBe("true");
    expect(en("#stopp")).not.toBeNull();
    expect(en("#mic")).toBe(mic);
    expect(en("#mic")!.closest("[hidden]")).not.toBeNull();
    expect(en("#pluss")!.closest("[hidden]")).not.toBeNull();
    expect(en(".cw-bar-send")).toBeNull();
    expect(en(".cw-bar-composer > .cw-bar-key")).toBeNull();
    expect(felt().readOnly).toBe(true);
    tegn({ opptak: undefined });
    expect(felt().readOnly).toBe(false);
    expect(en("#mic")!.closest("[hidden]")).toBeNull();
    expect(en(".cw-bar-send")).not.toBeNull();
  });

  it("never sends or runs what stands there, with Enter or ⌘⏎", async () => {
    bredde(false);
    const kjor = vi.fn(async () => ({ ok: true as const }));
    const { tegn, ref, send } = oppsett();
    act(() => ref.current!.settTekst("halv set"));
    tegn({ opptak: OPPTAK });
    await enter();
    await enter({ metaKey: true });
    tegn({ opptak: OPPTAK, tolkKommando: () => ({ slag: "grep", beskrivelse: "x", kjor }) });
    await enter();
    expect(send).not.toHaveBeenCalled();
    expect(kjor).not.toHaveBeenCalled();
    expect(felt().value).toBe("halv set");
    tegn({ opptak: undefined });
    await enter();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keeps Stopp for an answer that runs", async () => {
    bredde(false);
    const { tegn, ref } = oppsett({ send: async function* () { yield { type: "tekst", delta: "a" }; await new Promise(() => {}); } });
    act(() => ref.current!.settTekst("hei"));
    await enter();
    tegn({ opptak: OPPTAK });
    expect(en(".cw-bar-send")!.hasAttribute("data-stopp")).toBe(true);
  });

  it("a reading of half a sentence is not an error yet", () => {
    bredde(false);
    const { tegn, ref } = oppsett({ tolkKommando: () => ({ slag: "feil", feil: "Ukjent dato" }) });
    act(() => ref.current!.settTekst("review"));
    expect(en(".cw-bar-hint")!.dataset.slag).toBe("feil");
    tegn({ opptak: OPPTAK });
    expect(en(".cw-bar-hint")!.dataset.slag).toBe("mangler");
  });
});

describe("a command that lacks something", () => {
  it("is a muted hint with `mangler`, still not run by Enter", async () => {
    const { ref, send } = oppsett({ tolkKommando: () => ({ slag: "feil", feil: "Skriv datoen", mangler: true }) });
    await apne(ref);
    act(() => ref.current!.settTekst("review"));
    expect(en(".cw-bar-hint")!.dataset.slag).toBe("mangler");
    expect(en(".cw-bar-hint")!.textContent).toBe("Skriv datoen");
    await enter();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("pilleRom", () => {
  it("keeps the pill clear of the app's control, in px", () => {
    oppsett({ pilleRom: 49 });
    expect(en(".cw-bar-pill-shell")!.hasAttribute("data-rom")).toBe(true);
    expect(en(".cw-bar-pill-shell")!.style.paddingRight).toBe("49px");
  });
});

describe('bevegelse="livlig"', () => {
  it("marks the pressed button in the sheet until the finger lifts, the app's own too", async () => {
    const { ref } = oppsett({ bevegelse: "livlig", arkHoyre: <button type="button" id="ny"><i>+</i></button> });
    await apne(ref);
    const trykk = (type: string, mal: Element) => act(() => { mal.dispatchEvent(new Event(type, { bubbles: true })); });
    trykk("pointerdown", en("#ny i")!);
    expect(en("#ny")!.hasAttribute("data-trykt")).toBe(true);
    trykk("pointerup", document.body);
    expect(en("[data-trykt]")).toBeNull();
    trykk("pointerdown", en("#ny")!);
    trykk("pointercancel", document.body);
    expect(en("[data-trykt]")).toBeNull();
    trykk("pointerdown", en(".cw-bar-send")!); // disabled
    expect(en("[data-trykt]")).toBeNull();
  });
});

describe("the contract", () => {
  it("names every option, and the version is 0.32.0", () => {
    const doc = readFileSync(new URL("../docs/bar-contract.md", import.meta.url), "utf8");
    const del = doc.split(/^## Looks an app chooses$/m)[1]?.split(/^## /m)[0] ?? "";
    for (const navn of ["arkFelt", "feltStart", "skjulTomSend", "opptak", "pilleRom", "arkTom", "arkBunn", "bevegelse",
      "mangler", "cw-bar-treff"]) expect(del, navn).toContain(navn);
    const pakke = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    expect(pakke.version).toBe("0.32.0");
  });
});
