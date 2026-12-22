// @vitest-environment jsdom
// Where the pill stands on a phone. The numbers are measured in Safari on iOS 26.5: its callout menu (Cut, Copy, Paste)
// takes the 15 to 62 px next to the marked text, over or under it, and the keyboard leaves `innerHeight` as it was.
import { afterEach, describe, expect, it, vi } from "vitest";
import { plasserPille } from "../bar/inline/usePlassering";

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
