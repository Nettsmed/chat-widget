// @vitest-environment jsdom
// Where the pill stands on a phone. The numbers are measured in Safari on iOS 26.5: its callout menu (Cut, Copy, Paste)
// takes the 15 to 62 px next to the marked text, over or under it, and the keyboard leaves `innerHeight` as it was.
import { afterEach, describe, expect, it, vi } from "vitest";
import { plasserPille, synligDel, visFeltet, visKortet } from "../klosser/inline/usePlassering";

const HOYDE = 44;

function topp(rekt: { top: number; bottom: number }, mobil = true, bunnOpptatt?: number) {
  const el = document.createElement("button");
  Object.defineProperty(el, "offsetHeight", { value: HOYDE });
  plasserPille(mobil, bunnOpptatt)(el, { left: 20, ...rekt }, new DOMRect(0, 0, 360, 0));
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

describe("plasserPille with an app bar at the foot (bunnOpptatt)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const BAR = 80;

  it("stays clear of the bar: over the text, with the menu's room, when under it would land on the bar", () => {
    vi.stubGlobal("innerHeight", 390);
    const y = topp({ top: 150, bottom: 230 }, true, BAR);
    expect(y + HOYDE).toBeLessThanOrEqual(150 - 62);
    expect(topp({ top: 150, bottom: 230 }, true, 0)).toBeGreaterThan(390 - BAR - HOYDE); // without it: on the bar
  });

  it("stands under the text as before when that is already above the bar", () => {
    vi.stubGlobal("innerHeight", 714);
    expect(topp({ top: 226, bottom: 246 }, true, BAR)).toBe(topp({ top: 226, bottom: 246 }, true, 0));
  });

  it("lets a mouse's pill keep its place over the text, and stands above the bar when that is where the text is", () => {
    vi.stubGlobal("innerHeight", 800);
    expect(topp({ top: 300, bottom: 320 }, false, BAR)).toBe(300 - HOYDE - 6);
    expect(topp({ top: 740, bottom: 760 }, false, BAR) + HOYDE).toBeLessThanOrEqual(800 - BAR);
  });

  it("with no room clear of the bar, the text and the phone's menu at once, it stays on the bar, never on the text or the menu", () => {
    vi.stubGlobal("innerHeight", 390);
    const rekt = { top: 60, bottom: 260 };
    const y = topp(rekt, true, BAR);
    expect(y).toBe(topp(rekt, true, 0));
    expect(y).toBeGreaterThanOrEqual(rekt.bottom + 62);
  });

  it("with the keyboard up, the bar (under the keys) takes no room: the limit is the higher of keys and bar", () => {
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", { height: 404, scale: 1 });
    const rekt = { top: 230, bottom: 250 };
    expect(topp(rekt, true, BAR)).toBe(topp(rekt, true, 0));
    expect(topp(rekt, true, BAR)).toBeGreaterThan(250 + 62); // under the text and its menu, not the 118 of over it
  });

  it("with the keyboard up and the page panned, a bar under the keys still counts nothing", () => {
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", { height: 404, scale: 1, offsetTop: 40, pageTop: 40 });
    const rekt = { top: 270, bottom: 290 };
    expect(topp(rekt, true, 200)).toBe(topp(rekt, true, 0));
  });

  it("a bar as tall as the window, or taller, leaves the pill where it would be without it", () => {
    vi.stubGlobal("innerHeight", 390);
    for (const bar of [390, 400, 900]) {
      for (const rekt of [{ top: 150, bottom: 170 }, { top: 300, bottom: 320 }]) {
        expect(topp(rekt, true, bar)).toBe(topp(rekt, true, 0));
        expect(topp(rekt, false, bar)).toBe(topp(rekt, false, 0));
      }
    }
  });

  it("on iOS Safari rects count from what shows: a bar fixed to the window's foot has moved up by the pan", () => {
    // Window 735, the keyboard leaves 439 visible, the page is panned 289: the bar (115) stands at 735 - 289 - 115 = 331.
    vi.stubGlobal("innerHeight", 735);
    vi.stubGlobal("visualViewport", { height: 439, scale: 1, offsetTop: 289, pageTop: 289 });
    const dok = document.documentElement;
    const side = vi.spyOn(dok, "getBoundingClientRect").mockReturnValue(new DOMRect(0, -289, 0, 0));
    try {
      const rekt = { top: 260, bottom: 280 };
      const y = topp(rekt, true, 115);
      expect(y + HOYDE).toBeLessThanOrEqual(331 - 8);
      // Without the bar it is under the text, where the bar now stands.
      expect(topp(rekt, true, 0)).toBeGreaterThan(331 - HOYDE);
    } finally { side.mockRestore(); }
  });

  it("in Chrome the same pan counts from the layout, and the bar stays at the window's foot", () => {
    vi.stubGlobal("innerHeight", 735);
    vi.stubGlobal("visualViewport", { height: 439, scale: 1, offsetTop: 289, pageTop: 289 });
    // Chrome: the document's own place is 0, pageTop gives the visible part's top (289 to 728); the bar is at 620 to 735.
    const side = vi.spyOn(document.documentElement, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 0));
    try {
      const rekt = { top: 560, bottom: 580 };
      expect(topp(rekt, true, 115) + HOYDE).toBeLessThanOrEqual(620 - 8);
    } finally { side.mockRestore(); }
  });

  it("an omitted or zero bunnOpptatt leaves every placement as it was", () => {
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", { height: 404, scale: 1 });
    for (const rekt of [{ top: 330, bottom: 350 }, { top: 10, bottom: 700 }, { top: 80, bottom: 290 }, { top: 656, bottom: 676 }]) {
      expect(topp(rekt, true, 0)).toBe(topp(rekt, true));
      expect(topp(rekt, false, 0)).toBe(topp(rekt, false));
    }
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

describe("what shows", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("does not count a margin on the page itself, as an admin bar gives", () => {
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", { height: 714, scale: 1, pageTop: 0 });
    vi.spyOn(document.documentElement, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 46, 360, 2000));
    document.documentElement.style.marginTop = "46px";
    expect(synligDel()).toEqual({ topp: 0, bunn: 714 });
    document.documentElement.style.marginTop = "";
  });

  it("keeps the card's top under the edge of the pane it scrolls in", () => {
    vi.stubGlobal("innerHeight", 365);
    vi.stubGlobal("visualViewport", { height: 314, scale: 1 });
    const rute = document.body.appendChild(document.createElement("div"));
    rute.style.overflowY = "auto";
    const scrollBy = vi.fn();
    Object.defineProperties(rute, {
      scrollHeight: { value: 900 }, clientHeight: { value: 305 }, scrollBy: { value: scrollBy },
    });
    rute.getBoundingClientRect = () => new DOMRect(0, 60, 360, 305);
    const kort = rute.appendChild(document.createElement("div"));
    kort.className = "cw-inline-kort";
    kort.getBoundingClientRect = () => new DOMRect(0, 80, 340, 270);
    visKortet(kort);
    expect(scrollBy.mock.calls.map(([o]) => (o as ScrollToOptions).top)).toEqual([8]); // to 72, 12 under the edge
  });
});
