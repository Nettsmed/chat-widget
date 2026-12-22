// @vitest-environment jsdom
// The suggestions of an empty sheet are shown whole, with their label, or not at all. jsdom has no layout, so the
// sizes are given.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fokuserbare } from "../klosser/Ark";
import { AiBar, type Send, type TolkKommando } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const css = readFileSync(`${process.cwd()}/bar/bar.css`, "utf8");
const tolk: TolkKommando<null> = () => ({ slag: "tom" });
const send: Send<null> = async function* () {};

let rot: Root;
let vert: HTMLDivElement;
let nyStorrelse: () => void = () => {};

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: !query.includes("reduced-motion"), media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
  vi.stubGlobal("ResizeObserver", class {
    constructor(private f: () => void) {}
    observe() { nyStorrelse = this.f; }
    disconnect() {}
  });
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});

afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The sheet open, `rom` px high for the suggestions, which are `hoyde` px tall together. */
async function ark(rom: { v: number }, hoyde: number) {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("cw-bar-start") ? hoyde : 0;
  });
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("cw-bar-sheet-body") ? rom.v : 0;
  });
  act(() => rot.render(<AiBar tolkKommando={tolk} send={send} kontekst={null} startforslag={["a", "b", "c"]} />));
  await act(async () => vert.querySelector<HTMLButtonElement>(".cw-bar-pill")!.click());
}

const start = () => vert.querySelector<HTMLElement>(".cw-bar-start")!;

describe("suggestions in a sheet with little room", () => {
  it("hides the label and the suggestions together when they do not fit whole", async () => {
    await ark({ v: 38 }, 90);
    expect(start().hasAttribute("data-skjult")).toBe(true);
    expect(start().getAttribute("aria-hidden")).toBe("true");
  });

  it("shows them when they fit", async () => {
    await ark({ v: 120 }, 90);
    expect(start().hasAttribute("data-skjult")).toBe(false);
    expect(start().getAttribute("aria-hidden")).toBeNull();
  });

  it("shows them again when the room grows (the keyboard goes down)", async () => {
    const rom = { v: 38 };
    await ark(rom, 90);
    expect(start().hasAttribute("data-skjult")).toBe(true);
    rom.v = 300;
    act(() => nyStorrelse());
    expect(start().hasAttribute("data-skjult")).toBe(false);
  });

  it("draws a hidden one with visibility, so it still takes its place to be measured", () => {
    expect(css).toMatch(/\.cw-bar-start\[data-skjult\][^{]*\{[^}]*visibility:\s*hidden/);
  });

  it("hides them only while a keyboard is up: without one they scroll, as before", () => {
    expect(css).toMatch(/\.cw-bar-sheet\[data-tastatur\] \.cw-bar-start\[data-skjult\]\s*\{[^}]*visibility:\s*hidden/);
    expect(css).not.toMatch(/(^|\n)\.cw-bar-start\[data-skjult\]/);
    expect(css).toMatch(/(^|\n)\.cw-bar-start\s*\{[^}]*overflow-y:\s*auto/);
  });
});

describe("the focus trap", () => {
  it("without checkVisibility at all it still leaves out what a hidden parent hides", () => {
    vi.stubGlobal("Element", Element);
    const orig = Element.prototype.checkVisibility;
    // @ts-expect-error a browser that lacks the method
    delete Element.prototype.checkVisibility;
    try {
      const rot2 = document.createElement("div");
      rot2.innerHTML = `<div style="display:none"><div><button id="skjult">a</button></div></div><button id="synlig">b</button>`;
      document.body.append(rot2);
      expect(fokuserbare(rot2).map((e) => e.id)).toEqual(["synlig"]);
    } finally {
      if (orig) Element.prototype.checkVisibility = orig;
    }
  });

  it("leaves out what is hidden with visibility, so a hidden suggestion is never the trap's first stop", () => {
    const rot2 = document.createElement("div");
    rot2.innerHTML = `<div style="visibility:hidden"><button id="skjult">a</button></div><button id="synlig">b</button>`;
    document.body.append(rot2);
    expect(fokuserbare(rot2).map((e) => e.id)).toEqual(["synlig"]);
  });
});
