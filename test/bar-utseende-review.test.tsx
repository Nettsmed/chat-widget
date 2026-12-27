// @vitest-environment jsdom
// What the review of 0.32.0 found in the looks an app chooses: the focus and the start chips around a recording.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, type AiBarHandle, type AiBarProps } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type K = { side: string };
let rot: Root;
let vert: HTMLDivElement;

beforeEach(() => {
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});

afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function oppsett(telefon: boolean, ekstra: Partial<AiBarProps<K>> = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") ? true : telefon, media: query,
    addEventListener: () => {}, removeEventListener: () => {},
  }));
  const ref = createRef<AiBarHandle>();
  const tegn = (mer: Partial<AiBarProps<K>> = {}) => act(() => rot.render(
    <AiBar tolkKommando={() => ({ slag: "tom" })} send={async function* () { yield { type: "ferdig" }; }}
      kontekst={{ side: "test" }} ref={ref} feltVerktoy={<button type="button" id="mic">m</button>} {...ekstra} {...mer} />,
  ));
  tegn();
  if (telefon) act(() => { void ref.current!.apne(); });
  return { tegn };
}

const en = (css: string) => vert.querySelector<HTMLElement>(css);
const OPPTAK = { tekst: "ring", rad: <button type="button" id="stopp">■</button> };

it.each([[true, ".cw-bar-sheet"], [false, "textarea.cw-bar-field"]])(
  "a focus lost to the recording goes to its control, and back when it ends (phone: %s)", (telefon, etterpaa) => {
    const { tegn } = oppsett(telefon);
    en("#mic")!.focus();
    tegn({ opptak: OPPTAK });
    expect(document.activeElement).toBe(en("#stopp"));
    tegn({ opptak: undefined });
    expect(document.activeElement).toBe(en(etterpaa));
  });

it("an Enter held down on the mic does not press the recording's button too", () => {
  const { tegn } = oppsett(false);
  en("#mic")!.focus();
  tegn({ opptak: OPPTAK });
  const trykk = (repeat: boolean) => {
    const e = new KeyboardEvent("keydown", { key: "Enter", repeat, bubbles: true, cancelable: true });
    act(() => { en("#stopp")!.dispatchEvent(e); });
    return e.defaultPrevented;
  };
  expect(trykk(true)).toBe(true);
  expect(trykk(false)).toBe(false);
});

it("a focus that was elsewhere is left alone", () => {
  const { tegn } = oppsett(false);
  const annet = document.body.appendChild(document.createElement("input"));
  annet.focus();
  tegn({ opptak: OPPTAK });
  expect(document.activeElement).toBe(annet);
  tegn({ opptak: undefined });
  expect(document.activeElement).toBe(annet);
});

it("a command read while the app records promises no key", () => {
  const { tegn } = oppsett(false, {
    tolkKommando: () => ({ slag: "grep", beskrivelse: "Flytt til fredag", kjor: async () => ({ ok: true }) }),
  });
  expect(en(".cw-bar-hint")!.textContent).toContain("⏎");
  tegn({ opptak: OPPTAK });
  expect(en(".cw-bar-hint")!.textContent).toBe("Flytt til fredag");
});

it("the keys stay when the app takes them itself while it records", () => {
  const { tegn } = oppsett(false, {
    tolkKommando: () => ({ slag: "grep", beskrivelse: "Flytt til fredag", kjor: async () => ({ ok: true }) }),
  });
  const foer = en(".cw-bar-hint")!.textContent;
  tegn({ opptak: { ...OPPTAK, taster: true } });
  expect(en(".cw-bar-hint")!.textContent).toBe(foer);
  expect(foer).toContain("⏎");
});

it("arkBunn goes away while a keyboard is up", () => {
  const vv = Object.assign(new EventTarget(),
    { width: 390, height: window.innerHeight, offsetLeft: 0, offsetTop: 0, scale: 1 });
  vi.stubGlobal("visualViewport", vv);
  oppsett(true, { arkBunn: "24px" });
  expect(en(".cw-bar-sheet-foot")!.style.paddingBottom).toBe("24px");
  act(() => { vv.height -= 300; vv.dispatchEvent(new Event("resize")); });
  expect(en(".cw-bar-sheet-foot")!.style.paddingBottom).toBe("");
});

it("the start chips step aside while the app records", () => {
  const { tegn } = oppsett(true, { startforslag: ["w fre"] });
  expect(en(".cw-bar-start")).not.toBeNull();
  tegn({ opptak: OPPTAK });
  expect(en(".cw-bar-start")).toBeNull();
});
