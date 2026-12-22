// @vitest-environment jsdom
// Where the pill stands on a phone. The numbers are measured in Safari on iOS 26.5: its callout menu (Cut, Copy, Paste)
// takes the 15 to 62 px next to the marked text, over or under it, and the keyboard leaves `innerHeight` as it was.
import { afterEach, describe, expect, it, vi } from "vitest";
import { plasserPille, visFeltet } from "../bar/inline/usePlassering";

const HOYDE = 44;

function topp(rekt: { top: number; bottom: number }, mobil = true) {
  const el = document.createElement("button");
  Object.defineProperty(el, "offsetHeight", { value: HOYDE });
  plasserPille(mobil)(el, { left: 20, ...rekt }, new DOMRect(0, 0, 360, 0));
  return Number.parseFloat(el.style.top);
}

describe("plasserPille on a phone", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stands under the marked text, clear of the phone's own menu", () => {
    vi.stubGlobal("innerHeight", 714);
    expect(topp({ top: 226, bottom: 246 })).toBeGreaterThan(246 + 62);
  });

  it("stands over the marked text, clear of the menu, when there is no room under", () => {
    vi.stubGlobal("innerHeight", 714);
    expect(topp({ top: 656, bottom: 676 }) + HOYDE).toBeLessThan(656 - 62);
  });

  it("counts the keyboard as no room", () => {
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", { height: 404, scale: 1 });
    expect(topp({ top: 330, bottom: 350 }) + HOYDE).toBeLessThan(330 - 62);
  });

  it("stays on the screen when the marked text fills it", () => {
    vi.stubGlobal("innerHeight", 714);
    const y = topp({ top: 10, bottom: 700 });
    expect(y).toBeGreaterThanOrEqual(8);
    expect(y + HOYDE).toBeLessThanOrEqual(714);
  });

  it("stands under several lines when the gap fits on neither side: the menu is over them or right under", () => {
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", { height: 404, scale: 1 });
    expect(topp({ top: 80, bottom: 290 })).toBeGreaterThanOrEqual(290 + 62);
  });

  it("counts from what shows where the browser measures from the layout, as Chrome does", () => {
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", { height: 404, scale: 1, pageTop: 200 });
    expect(topp({ top: 450, bottom: 470 })).toBeGreaterThan(470 + 62); // 200 to 604 shows
  });

  it("a mouse has no such menu: right over the text", () => {
    vi.stubGlobal("innerHeight", 800);
    expect(topp({ top: 300, bottom: 320 }, false)).toBe(300 - HOYDE - 6);
  });
});

describe("visFeltet, when the keyboard is up", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** What the page is scrolled by, for a card and its field at these places with 314 px over the keyboard. */
  function rullet(kort: [number, number], felt: [number, number]) {
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    vi.stubGlobal("innerHeight", 365);
    vi.stubGlobal("visualViewport", { height: 314, scale: 1 });
    const boks = document.createElement("div");
    boks.className = "cw-inline-kort";
    const inni = boks.appendChild(document.createElement("div"));
    boks.getBoundingClientRect = () => new DOMRect(0, kort[0], 340, kort[1] - kort[0]);
    inni.getBoundingClientRect = () => new DOMRect(0, felt[0], 300, felt[1] - felt[0]);
    visFeltet(inni);
    return scrollBy.mock.calls.map(([o]) => (o as ScrollToOptions).top);
  }

  it("brings back the top of a card with room for all of it: Safari puts the field in the middle", () => {
    expect(rullet([-44, 196], [135, 179])).toEqual([-56]);
  });

  it("brings up the foot of a card with room for all of it", () => {
    expect(rullet([100, 340], [265, 309])).toEqual([38]);
  });

  it("leaves a card that is all in view, and a taller one whose field is", () => {
    expect(rullet([20, 260], [199, 243])).toEqual([]);
    expect(rullet([-200, 250], [189, 233])).toEqual([]);
  });

  it("brings the field out when the card is too tall for what shows", () => {
    expect(rullet([-50, 400], [339, 383])).toEqual([81]);
  });
});
