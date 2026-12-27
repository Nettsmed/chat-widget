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

it("a focus that was elsewhere is left alone", () => {
  const { tegn } = oppsett(false);
  const annet = document.body.appendChild(document.createElement("input"));
  annet.focus();
  tegn({ opptak: OPPTAK });
  expect(document.activeElement).toBe(annet);
  tegn({ opptak: undefined });
  expect(document.activeElement).toBe(annet);
});

it("the start chips step aside while the app records", () => {
  const { tegn } = oppsett(true, { startforslag: ["w fre"] });
  expect(en(".cw-bar-start")).not.toBeNull();
  tegn({ opptak: OPPTAK });
  expect(en(".cw-bar-start")).toBeNull();
});
