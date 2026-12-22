// @vitest-environment jsdom
// The suggestions of an empty sheet are shown whole, with their label, or not at all; and the opened chips show
// whole rows. jsdom has no layout, so the sizes are given; the browser probe (demo/kontekst-probe.mjs) measures.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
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
    expect(css).toMatch(/\.cw-bar-start\[data-skjult\]\s*\{[^}]*visibility:\s*hidden/);
  });
});

describe("opened chips", () => {
  it("wrap over the full width with the field on its own row, also on a phone on its side", () => {
    expect(css).toMatch(
      /\.cw-bar-sheet\[data-lav\] \.cw-bar-composer\[data-kontekst-apen\]\s*\{[^}]*flex-wrap:\s*wrap/,
    );
    const smalt = /data-lav\] \.cw-bar-composer\[data-kontekst-apen\] \.cw-bar-chip-slot\s*\{[^}]*max-width:\s*50%/;
    expect(css).not.toMatch(smalt);
  });

  it("scroll in whole rows: the box is a whole number of rows high, and snaps to them", () => {
    expect(css).toMatch(/\.cw-bar-ctx\[data-apen\]\s*\{[^}]*max-height:\s*calc\(3 \* 30px/);
    expect(css).toMatch(/\.cw-bar-sheet-foot \.cw-bar-ctx\[data-apen\]\s*\{[^}]*max-height:\s*calc\(3 \* 38px/);
    expect(css).toMatch(/\.cw-bar-ctx\[data-apen\]\s*\{[^}]*scroll-snap-type:\s*y/);
  });
});
