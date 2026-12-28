// @vitest-environment jsdom
// The mobile sheet and its pill: drag, keyboard, capsule, slots, start chips, focus, Esc, and no desktop frame.
// A drag, a hide or a keyboard change never stops an answer, loses typed text or sends anything.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act, Activity, createRef, useState } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import {
  AiBar, ryddTraad, type AiBarHandle, type AiBarProps, type BarHendelse, type BarTraad, type Send, type TolkKommando,
} from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type K = { side: string };
const KONTEKST: K = { side: "test" };

let rot: Root;
let vert: HTMLDivElement;

/** Phone width. `rolig`: the user asked for reduced motion, so a drag ends without a timer. */
function telefon(rolig = true) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") ? rolig : true, media: query,
    addEventListener: () => {}, removeEventListener: () => {},
  }));
}

beforeEach(() => {
  telefon();
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});

afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const tolk: TolkKommando<K> = (tekst) => (tekst.trim() ? { slag: "ai", tekst: tekst.trim() } : { slag: "tom" });

/** A `send` whose answers the test ends itself, one per call. */
function styrtSend() {
  const slutt: ((h: BarHendelse) => Promise<void>)[] = [];
  const signaler: AbortSignal[] = [];
  const send: Send<K> = async function* (_m, _k, signal) {
    signaler.push(signal);
    let gi: (h: BarHendelse) => void = () => {};
    const kommer = new Promise<BarHendelse>((ok) => { gi = ok; });
    slutt.push(async (h) => { await act(async () => gi(h)); });
    yield { type: "tekst", delta: "Halvt" };
    yield await kommer;
  };
  return { send: vi.fn(send), slutt, signaler };
}

function oppsett(ekstra: Partial<AiBarProps<K>> = {}) {
  const ref = createRef<AiBarHandle>();
  const s = styrtSend();
  const props = { tolkKommando: tolk, send: s.send, kontekst: KONTEKST, ref, ...ekstra };
  act(() => rot.render(<AiBar {...props} />));
  return { ...s, ref };
}

const en = <T extends Element = HTMLElement>(css: string) => vert.querySelector<T>(css);
const ark = () => en(".cw-bar-sheet");
const pille = () => en<HTMLButtonElement>(".cw-bar-pill");
const kapsel = () => en<HTMLButtonElement>(".cw-bar-capsule");
const felt = () => en<HTMLTextAreaElement>("textarea");
const trykk = (el: HTMLElement | null) => act(async () => el!.click());
const tast = (mal: EventTarget, init: KeyboardEventInit) => act(async () => {
  mal.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
});

function skriv(tekst: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), tekst);
    felt()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function spor(tekst = "Hva er neste steg?") {
  if (!ark()) await trykk(pille());
  skriv(tekst);
  await tast(felt()!, { key: "Enter" });
}

/**
 * Animation frames the test runs itself. The thread pins itself to the bottom for a few frames after its content
 * changes, and writes `scrollTop` while it does. A test that then gives the thread a height must let the pin end
 * first, or the pin follows the new height and the thread is no longer at the top. Call before `oppsett`.
 */
function ramme() {
  const ko: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => ko.push(f));
  return async (antall = 4) => {
    for (let i = 0; i < antall; i++) await act(async () => { for (const f of ko.splice(0)) f(0); });
  };
}

/** One finger from y=100 through `punkter` ([y, ms]), then up at `slippMs`. */
async function dra(mal: Element, punkter: [number, number][], slippMs: number, slutt = "touchend") {
  const hendelse = (type: string, y: number | null, t: number) => {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, "touches", { value: y === null ? [] : [{ clientX: 50, clientY: y }] });
    Object.defineProperty(e, "timeStamp", { value: t });
    mal.dispatchEvent(e);
    return e;
  };
  let siste: Event | undefined;
  await act(async () => {
    hendelse("touchstart", 100, 0);
    for (const [y, t] of punkter) siste = hendelse("touchmove", y, t);
    hendelse(slutt, null, slippMs);
  });
  return siste;
}

/** Every `ResizeObserver` made after this call. Returns the browser telling them all of a new size. */
function observatorer() {
  const alle = new Set<() => void>();
  vi.stubGlobal("ResizeObserver", class {
    constructor(private f: () => void) {}
    observe() { alle.add(this.f); }
    disconnect() { alle.delete(this.f); }
  });
  return Object.assign(() => alle.forEach((f) => f()), { antall: () => alle.size });
}

describe("drag to hide", () => {
  it.each([".cw-bar-grab", ".cw-bar-sheet-head b", ".cw-bar-sheet-body"])("96 px down from %s hides", async (fra) => {
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    await trykk(pille());
    await dra(en(fra)!, [[150, 200], [196, 400]], 600);
    expect(ark()).toBeNull();
    expect(onApenEndret).toHaveBeenLastCalledWith(false);
  });

  it("a short slow drag springs back; a fast one hides; an upward flick keeps", async () => {
    oppsett();
    await trykk(pille());
    await dra(en(".cw-bar-grab")!, [[150, 200], [195, 400]], 600);
    expect(ark()).not.toBeNull();
    expect(ark()!.style.transform).toBe("");
    await dra(en(".cw-bar-grab")!, [[350, 200], [300, 250]], 260);
    expect(ark()).not.toBeNull();
    await dra(en(".cw-bar-grab")!, [[110, 10], [150, 50]], 60);
    expect(ark()).toBeNull();
  });

  it("a drag that starts in a scrolled thread, or in the field, is left to the browser", async () => {
    oppsett();
    await spor();
    en(".cw-bar-thread")!.scrollTop = 40;
    const e = await dra(en(".cw-bar-message")!, [[200, 100], [400, 200]], 210);
    expect(e!.defaultPrevented).toBe(false);
    await dra(felt()!, [[200, 100], [400, 200]], 210);
    expect(ark()).not.toBeNull();
  });

  it("takes a slow pull at the top before the browser does, and drops one the browser has", async () => {
    const festFerdig = ramme();
    oppsett();
    await spor();
    await festFerdig();
    const e = await dra(en(".cw-bar-thread")!, [[104, 50]], 60);
    expect(e!.defaultPrevented).toBe(true);
    en(".cw-bar-thread")!.style.overflowY = "auto";
    Object.defineProperty(en(".cw-bar-thread")!, "scrollHeight", { value: 1000 });
    // The first pixel decides: iOS starts its own scroll on a first move nobody took.
    expect((await dra(en(".cw-bar-thread")!, [[101, 10]], 20))!.defaultPrevented).toBe(true);
    expect((await dra(en(".cw-bar-thread")!, [[99, 10]], 20))!.defaultPrevented).toBe(false); // up: the browser's
    const nettleserens = (type: string, y: number | null) => {
      const h = new Event(type, { bubbles: true, cancelable: false });
      Object.defineProperty(h, "touches", { value: y === null ? [] : [{ clientX: 50, clientY: y }] });
      en(".cw-bar-thread")!.dispatchEvent(h);
    };
    await act(async () => {
      nettleserens("touchstart", 100);
      nettleserens("touchmove", 300);
      nettleserens("touchend", null);
    });
    expect(ark()).not.toBeNull();
  });

  it("a touch taken on its first pixel that turns upwards scrolls the thread, and never the sheet", async () => {
    const festFerdig = ramme();
    oppsett();
    await spor();
    await festFerdig();
    const t = en(".cw-bar-thread")!;
    t.style.overflowY = "auto";
    Object.defineProperty(t, "scrollHeight", { value: 1000 });
    t.scrollTop = 0;
    const e = await dra(t, [[101, 10], [97, 30], [60, 60], [40, 90]], 100);
    expect(e!.defaultPrevented).toBe(true); // iOS gives no scroll once the first move was taken
    expect(t.scrollTop).toBe(60);
    expect(ark()!.style.transform).toBe("");
    t.scrollTop = 0;
    await dra(t, [[101, 10], [60, 60], [300, 90]], 100);
    expect(ark()).not.toBeNull(); // back down in the same touch: still a scroll
  });

  it("such a scroll goes on in the thread when an area inside it has no more", async () => {
    const festFerdig = ramme();
    oppsett();
    await spor();
    await festFerdig();
    const t = en(".cw-bar-thread")!;
    const indre = t.appendChild(document.createElement("div"));
    for (const [el, maks] of [[t, 900], [indre, 10]] as const) {
      let topp = 0;
      el.style.overflowY = "auto";
      Object.defineProperty(el, "scrollHeight", { value: maks });
      const set = (y: number) => { topp = Math.min(maks, Math.max(0, y)); };
      Object.defineProperty(el, "scrollTop", { get: () => topp, set });
    }
    await dra(indre, [[101, 10], [40, 90]], 100);
    expect([indre.scrollTop, t.scrollTop]).toEqual([10, 50]);
  });

  it("leaves a tap that shakes a pixel on a button or a link in a long thread alone", async () => {
    const festFerdig = ramme();
    oppsett();
    await spor();
    await festFerdig();
    const t = en(".cw-bar-thread")!;
    t.style.overflowY = "auto";
    Object.defineProperty(t, "scrollHeight", { value: 1000 });
    for (const slag of ["button", "a", "label"]) {
      const inni = t.appendChild(document.createElement(slag)).appendChild(document.createElement("span"));
      expect((await dra(inni, [[101, 10]], 20))!.defaultPrevented).toBe(false);
      expect((await dra(inni, [[104, 10]], 20))!.defaultPrevented).toBe(true);
    }
  });

  it("leaves the first pixel alone in an area that scrolls sideways", async () => {
    oppsett();
    await spor();
    const t = en(".cw-bar-thread")!;
    const tabell = t.appendChild(document.createElement("div"));
    tabell.style.overflowX = "auto";
    Object.defineProperty(tabell, "scrollWidth", { value: 900 });
    expect((await dra(tabell, [[101, 10]], 20))!.defaultPrevented).toBe(false);
    expect((await dra(tabell, [[104, 10]], 20))!.defaultPrevented).toBe(true);
  });

  it("an interrupted touch springs back", async () => {
    oppsett();
    await trykk(pille());
    await dra(en(".cw-bar-grab")!, [[400, 200]], 210, "touchcancel");
    expect(ark()).not.toBeNull();
  });

  it("slides out before it hides when motion is allowed", async () => {
    telefon(false);
    oppsett();
    await trykk(pille());
    vi.useFakeTimers();
    await dra(en(".cw-bar-grab")!, [[300, 200]], 400);
    expect(ark()!.style.transition).toContain("transform");
    act(() => { vi.advanceTimersByTime(300); });
    expect(ark()).toBeNull();
  });

  it("one quick move is a flick: its speed counts from where the finger landed", async () => {
    oppsett();
    await trykk(pille());
    await dra(en(".cw-bar-grab")!, [[160, 20]], 24);
    expect(ark()).toBeNull();
  });

  it("follows the finger when the text under it is replaced by the stream", async () => {
    oppsett();
    await spor();
    const linje = en('[data-rolle="assistent"]')!.appendChild(document.createElement("p"));
    const hendelse = (type: string, y: number | null, t: number) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, "touches", { value: y === null ? [] : [{ clientX: 50, clientY: y }] });
      Object.defineProperty(e, "timeStamp", { value: t });
      linje.dispatchEvent(e);
    };
    await act(async () => {
      hendelse("touchstart", 100, 0);
      hendelse("touchmove", 140, 200);
      linje.remove();
      hendelse("touchmove", 150, 400);
    });
    expect(ark()!.style.transform).toContain("50px");
    await act(async () => { hendelse("touchend", null, 600); });
    expect(ark()!.style.transform).toBe("");
  });

  it("leaves a scrolled area or a menu inside the sheet to itself", async () => {
    oppsett({ arkVenstre: <div role="menu" id="meny"><i>Valg</i></div> });
    await spor();
    const liste = en('[data-rolle="assistent"]')!.appendChild(document.createElement("div"));
    liste.scrollTop = 30;
    await dra(liste, [[200, 100], [400, 200]], 400);
    await dra(en("#meny i")!, [[200, 100], [400, 200]], 400);
    expect(ark()).not.toBeNull();
  });

  it("does not stop the answer, lose the text or send anything", async () => {
    const { send, signaler, slutt } = oppsett();
    await spor();
    skriv("halvskrevet");
    await dra(en(".cw-bar-grab")!, [[300, 200]], 400);
    expect(ark()).toBeNull();
    expect(signaler[0]!.aborted).toBe(false);
    await slutt[0]!({ type: "ferdig" });
    await trykk(pille());
    expect(felt()!.value).toBe("halvskrevet");
    expect(en('.cw-bar-message[data-tilstand="ferdig"]')?.textContent).toContain("Halvt");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("the keyboard", () => {
  function synligFlate() {
    const vv = Object.assign(new EventTarget(), { width: 390, height: 800, offsetLeft: 0, offsetTop: 0, scale: 1 });
    vi.stubGlobal("innerHeight", 800);
    vi.stubGlobal("visualViewport", vv);
    return async (height: number, offsetTop = 0) => {
      Object.assign(vv, { height, offsetTop });
      await act(async () => { vv.dispatchEvent(new Event("resize")); });
    };
  }

  it("every text control is at least 16px: under that, iOS zooms in on focus", async () => {
    const stil = document.head.appendChild(document.createElement("style"));
    stil.textContent = readFileSync("bar/bar.css", "utf8");
    vert.style.fontSize = "13px";
    const liten = { fontSize: "13px" };
    oppsett({
      arkVenstre: <div style={liten}><input className="egen" /></div>,
      feltVerktoy: <div style={liten}><select /></div>,
      renderData: () => <div style={liten}><textarea className="i-svaret" /></div>,
      traad: { turer: [{ id: "1", sporsmal: "?", statuser: [], tekst: "", data: [{ navn: "x", verdi: 1 }],
        tilstand: "ferdig" }] },
    });
    await trykk(pille());
    const felter = [...vert.querySelectorAll("input, select, textarea")];
    expect(felter).toHaveLength(4);
    for (const f of felter) expect(parseFloat(getComputedStyle(f).fontSize)).toBeGreaterThanOrEqual(16);
    stil.remove();
  });

  it("lifts the sheet, ignores a change under 80 px, and lets it down again", async () => {
    const sett = synligFlate();
    const { signaler, send } = oppsett();
    await spor();
    skriv("mer");
    await sett(730);
    expect(ark()!.style.height).toBe("");
    await sett(460, 40);
    // Top at the visible area's own top, so the head stays in view, and the foot ends where the keyboard starts.
    expect(ark()!.style.top).toContain("50px");
    expect(ark()!.style.height).toContain("450px");
    expect(ark()!.dataset.tastatur).toBe("true");
    await sett(800);
    expect([ark()!.style.top, ark()!.style.height]).toEqual(["", ""]);
    expect([felt()!.value, signaler[0]!.aborted, send.mock.calls.length]).toEqual(["mer", false, 1]);
  });

  // Measured on iOS 27.2 with the keyboard up: 411, then 511, with the last 58 px behind Safari's own bar.
  it("does not follow a height that grows while someone types", async () => {
    const sett = synligFlate();
    oppsett();
    await trykk(pille());
    const hoyde = () => ark()!.style.height;
    felt()!.focus();
    await sett(411);
    await sett(511);
    expect(hoyde()).toContain("401px");
    await sett(380); // taller keys: at once
    expect(hoyde()).toContain("370px");
    await sett(411);
    await sett(511); // a real growth, then the false one: still no nearer the bar
    expect(hoyde()).toContain("370px");
    await act(async () => { felt()!.blur(); await new Promise((f) => setTimeout(f)); });
    expect(hoyde()).toContain("501px"); // nobody types: as the browser says
    felt()!.focus();
    await sett(411);
    await sett(800);
    expect(hoyde()).toBe(""); // the keyboard is gone
  });

  // Measured on iOS 27.2 when the phone turns back to portrait: 240, then 411.
  it("does not hold on to the passing height of a phone that turns", async () => {
    const sett = synligFlate();
    oppsett();
    await trykk(pille());
    felt()!.focus();
    await sett(240);
    await sett(411);
    expect(ark()!.style.height).toContain("401px");
  });

  it("lets go when a turn comes in steps, each no larger than Safari's bar", async () => {
    const sett = synligFlate();
    oppsett();
    await trykk(pille());
    felt()!.focus();
    await sett(122);
    await sett(222);
    await sett(322);
    expect(ark()!.style.height).toContain("112px");
    await sett(411);
    expect(ark()!.style.height).toContain("401px");
  });

  // Measured on iOS 27.2: 324 with the emoji keyboard, 411 with letters. The false growth on top makes 187.
  it("keeps the field above Safari's bar when the false height follows the emoji keyboard", async () => {
    const sett = synligFlate();
    oppsett();
    await trykk(pille());
    felt()!.focus();
    for (const hoyde of [411, 324, 411, 511]) await sett(hoyde);
    expect(ark()!.style.height).toContain("314px");
  });

  it("follows a new width while someone types", async () => {
    const sett = synligFlate();
    oppsett();
    await trykk(pille());
    felt()!.focus();
    await sett(300);
    Object.assign(window.visualViewport!, { width: 844 });
    await sett(411);
    expect(ark()!.style.height).toContain("401px");
  });

  it("the head gives way only when the keyboard leaves no room for it", async () => {
    const sett = synligFlate();
    oppsett();
    await trykk(pille());
    const lav = () => ark()!.dataset.lav;
    await sett(411);
    expect(lav()).toBeUndefined();
    await sett(220);
    expect(lav()).toBeUndefined();
    await sett(219);
    expect(lav()).toBe("true");
    await sett(142); // measured on iOS 26.5, on its side
    expect(lav()).toBe("true");
    await sett(800);
    expect(lav()).toBeUndefined();
    Object.assign(window.visualViewport!, { scale: 4 }); // zoomed in, no keyboard
    await sett(200);
    expect(lav()).toBeUndefined();
  });

  /** A thread 1000 px long in a window the test sizes; `endre` is the browser reporting the new size. */
  function maalbarTraad() {
    const endre = observatorer();
    let hoyde = 500;
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => hoyde);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(1000);
    return (ny: number) => act(async () => { hoyde = ny; endre(); });
  }
  afterEach(() => vi.restoreAllMocks());

  it("a thread at the bottom stays there", async () => {
    const sett = maalbarTraad();
    oppsett();
    await spor();
    en(".cw-bar-thread")!.scrollTop = 500;
    await sett(200);
    expect(en(".cw-bar-thread")!.scrollTop).toBe(1000); // jsdom does not clamp: this is scrollHeight
    expect(en(".cw-bar-jump")).toBeNull();
  });

  it("a finger scroll counts, although the browser cancels the pointer when it takes over", async () => {
    const sett = maalbarTraad();
    oppsett();
    await spor();
    const t = en(".cw-bar-thread")!;
    t.scrollTop = 500;
    await act(async () => { await new Promise((f) => setTimeout(f, 80)); });
    const finger = (type: string, y: number | null) => t.dispatchEvent(Object.defineProperty(
      new Event(type, { bubbles: true }), "touches", { value: y === null ? [] : [{ clientX: 50, clientY: y }] }));
    const peker = (type: string) => t.dispatchEvent(Object.assign(
      new Event(type, { bubbles: true }), { pointerType: "touch", clientY: 100 }));
    await act(async () => {
      t.dispatchEvent(new Event("scroll"));
      peker("pointerdown");
      finger("touchstart", 100);
      finger("touchmove", 130);
      peker("pointercancel");
      finger("touchmove", 300);
      t.scrollTop = 300;
      t.dispatchEvent(new Event("scroll"));
      finger("touchend", null);
      t.dispatchEvent(new Event("scrollend"));
    });
    await sett(200);
    expect(t.scrollTop).toBe(300);
    expect(en(".cw-bar-jump")).not.toBeNull();
  });

  it("a thread scrolled up stays put and offers «Nytt svar»", async () => {
    const sett = maalbarTraad();
    oppsett();
    await spor();
    const t = en(".cw-bar-thread")!;
    t.scrollTop = 500; // the bottom, as a browser would clamp it
    await act(async () => { await new Promise((f) => setTimeout(f, 80)); }); // the pin lets go after two frames
    await act(async () => {
      t.dispatchEvent(new Event("scroll"));
      t.dispatchEvent(new WheelEvent("wheel", { deltaY: -50 }));
      t.scrollTop = 300;
      t.dispatchEvent(new Event("scroll"));
      t.dispatchEvent(new Event("scrollend"));
    });
    await sett(200);
    expect(t.scrollTop).toBe(300);
    expect(en(".cw-bar-jump")?.textContent).toBe("Nytt svar");
  });
});

describe("a phone that turns", () => {
  /** A width the test changes: true is the phone's layout, false the desktop bar. */
  function skjerm(smal: boolean) {
    let naa = smal;
    const lyttere = new Set<() => void>();
    vi.stubGlobal("matchMedia", (media: string) => ({
      get matches() { return media.includes("reduced-motion") || naa; }, media,
      addEventListener: (_: string, f: () => void) => { lyttere.add(f); },
      removeEventListener: (_: string, f: () => void) => { lyttere.delete(f); },
    }));
    return (ny: boolean) => act(async () => { naa = ny; lyttere.forEach((f) => f()); });
  }
  const form = () => en(".cw-bar")!.dataset.flate;
  const strommer = () => en('.cw-bar-message[data-tilstand="strommer"]')?.textContent ?? "";
  const lukkArk = () => trykk(en(".cw-bar-sheet-head [aria-label='Lukk']"));

  it("keeps the open sheet, its field, the focus, the text and the running answer, and tells the app nothing",
    async () => {
      const snu = skjerm(true);
      const onApenEndret = vi.fn();
      const { send, signaler, slutt } = oppsett({ onApenEndret });
      await spor();
      skriv("halvskrevet");
      felt()!.focus();
      const [arket, feltet] = [ark(), felt()];
      for (const smal of [false, true, false]) {
        await snu(smal);
        expect([ark() === arket, felt() === feltet, document.activeElement === feltet, felt()!.value, form()])
          .toEqual([true, true, true, "halvskrevet", "mobil"]);
        expect(strommer()).toContain("Halvt");
        expect(en('[data-stopp="true"]')).not.toBeNull();
      }
      expect(signaler[0]!.aborted).toBe(false);
      await slutt[0]!({ type: "ferdig" });
      expect(en('.cw-bar-message[data-tilstand="ferdig"]')?.textContent).toContain("Halvt");
      expect(send).toHaveBeenCalledTimes(1);
      expect(onApenEndret.mock.calls).toEqual([[true]]);
      await snu(true);
      await lukkArk();
      expect([ark(), document.activeElement === pille(), form()]).toEqual([null, true, "mobil"]);
    });

  it("takes the desktop form when the sheet closes on its side, without raising the keyboard", async () => {
    const snu = skjerm(true);
    const onApenEndret = vi.fn();
    const { ref, signaler } = oppsett({ onApenEndret });
    await spor();
    skriv("halvskrevet");
    felt()!.focus();
    await snu(false);
    await lukkArk();
    expect([ark(), pille(), form(), felt()!.value]).toEqual([null, null, "desktop", "halvskrevet"]);
    expect(document.activeElement).toBe(en(".cw-bar"));
    expect(onApenEndret.mock.calls).toEqual([[true], [false]]);
    act(() => ref.current!.apne());
    expect(strommer()).toContain("Halvt");
    expect(signaler[0]!.aborted).toBe(false);
    await snu(true);
    expect([ark(), pille() !== null, form()]).toEqual([null, true, "mobil"]);
  });

  it("keeps the text and the running answer from the desktop bar to the sheet", async () => {
    const snu = skjerm(false);
    const { send, signaler } = oppsett();
    skriv("Hva er neste steg?");
    await tast(felt()!, { key: "Enter" });
    skriv("halvskrevet");
    await snu(true);
    expect([ark(), form()]).toEqual([null, "mobil"]);
    await trykk(pille());
    expect(felt()!.value).toBe("halvskrevet");
    expect(strommer()).toContain("Halvt");
    expect(en('[data-stopp="true"]')).not.toBeNull();
    expect([signaler[0]!.aborted, send.mock.calls.length]).toEqual([false, 1]);
  });

  it("the field takes the height its text has at the new width", async () => {
    let [hoyde, bredde] = [100, 300];
    const maal = [
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(() => hoyde),
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => bredde),
    ];
    const meld = observatorer();
    oppsett();
    await trykk(pille());
    expect(felt()!.style.height).toBe("100px");
    hoyde = 40;
    const ramme = () => act(async () => { meld(); await new Promise(requestAnimationFrame); });
    await ramme(); // its own new height is no reason to measure again
    expect(felt()!.style.height).toBe("100px");
    bredde = 700;
    await ramme();
    expect(felt()!.style.height).toBe("40px");
    expect(meld.antall()).toBe(1);
    await lukkArk();
    expect(meld.antall()).toBe(0);
    maal.forEach((m) => m.mockRestore());
  });
});

describe("the page behind", () => {
  const last = () => [...document.querySelectorAll("[data-cw-bar-las]")];

  it("is locked while the sheet is open, and a touch with nothing to scroll does not reach it", async () => {
    document.documentElement.style.overflow = "clip";
    const { ref } = oppsett();
    await trykk(pille());
    expect(last()).toEqual([document.documentElement]);
    const opp = await dra(en(".cw-bar-sheet-foot")!, [[60, 100]], 110);
    expect(opp!.defaultPrevented).toBe(true);
    act(() => ref.current!.lukk());
    expect(last()).toEqual([]);
    expect(document.documentElement.style.overflow).toBe("clip");
    document.documentElement.style.overflow = "";
  });

  // demo/scroll-probe.mjs shows in a browser what the wrong element does: the page jumps to its top.
  it("is locked on <body> when <html> sets no overflow, and an app dialog's own lock never sees it", async () => {
    document.body.style.overflow = "auto";
    const { ref } = oppsett();
    await trykk(pille());
    expect(last()).toEqual([document.body]);
    // An app dialog opens over the sheet and outlives it. It saves and restores the inline style, as most do.
    const lagret = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    act(() => ref.current!.lukk());
    expect(last()).toEqual([]);
    expect(document.body.style.overflow).toBe("hidden");
    document.body.style.overflow = lagret;
    expect(document.body.style.overflow).toBe("auto");
    document.body.style.overflow = "";
  });

  it("the lock has its rule in bar.css, and the surface below the sheet covers its border", () => {
    const css = readFileSync("bar/bar.css", "utf8");
    expect(css).toMatch(/\.cw-bar-sheet::after \{[^}]*left: -1px;\s+right: -1px;/);
    expect(css).toMatch(/\[data-cw-bar-las\] \{\s+overflow: hidden !important;\s+\}/);
  });

  /** The page's place as jsdom has none: `til` moves it as the browser does, `er` reads it. */
  function sideplass(start: number) {
    let y = start;
    const spion = [
      vi.spyOn(window, "scrollY", "get").mockImplementation(() => y),
      vi.spyOn(window, "scrollTo").mockImplementation(((v: ScrollToOptions) => {
        expect(v.behavior).toBe("instant");
        y = v.top!;
      }) as typeof window.scrollTo),
    ];
    return {
      er: () => y,
      til: (ny: number) => { y = ny; window.dispatchEvent(new Event("scroll")); },
      slipp: () => spion.forEach((s) => s.mockRestore()),
    };
  }

  it("holds its place while the sheet is open, whatever moves it, and lets go on close", async () => {
    const side = sideplass(700);
    const { ref } = oppsett();
    await trykk(pille());
    side.til(1175); // iOS, as the keyboard comes up again
    expect(side.er()).toBe(700);
    act(() => ref.current!.lukk());
    expect(side.er()).toBe(700);
    side.til(1175);
    expect(side.er()).toBe(1175);
    // Moved without a scroll event before the close: put back as it closes.
    const plass = vi.spyOn(window, "scrollY", "get").mockReturnValue(1300);
    await trykk(pille());
    plass.mockReturnValue(1390);
    act(() => ref.current!.lukk());
    expect(window.scrollTo).toHaveBeenLastCalledWith({ left: 0, top: 1300, behavior: "instant" });
    side.slipp();
  });

  /** The user's next touch, on the sheet's title. */
  const beror = () => en(".cw-bar-sheet-head b")!.dispatchEvent(
    Object.assign(new Event("touchstart", { bubbles: true }), { touches: [{ clientX: 50, clientY: 100 }] }),
  );

  it("follows the page after a navigation, and holds again from the next touch", async () => {
    const side = sideplass(700);
    const { ref } = oppsett();
    await trykk(pille());
    const adresse = location.href;
    history.replaceState(null, "", "?status=open#rad"); // a command of the app's: the same page
    side.til(1175);
    expect(side.er()).toBe(700);
    history.pushState(null, "", "/ny");
    felt()!.dispatchEvent(new Event("focusin", { bubbles: true })); // the new page takes the focus first
    for (const y of [650, 300, 0]) side.til(y); // the router scrolls in steps
    expect(side.er()).toBe(0);
    beror();
    side.til(475); // the keyboard
    expect(side.er()).toBe(0);
    act(() => ref.current!.lukk());
    expect(side.er()).toBe(0);
    history.replaceState(null, "", adresse);
    side.slipp();
  });

  // Measured on iOS: a page at 700 goes to 824 on its side, and 124 back again.
  it("holds the page at one place for each width, and forgets them on a new path", async () => {
    let px = 402;
    const bredde = vi.spyOn(document.documentElement, "clientWidth", "get").mockImplementation(() => px);
    const side = sideplass(700);
    const { ref } = oppsett();
    await trykk(pille());
    const snu = (ny: number, y: number) => {
      px = ny;
      side.til(y);
      return side.er();
    };
    expect(snu(402, 1173)).toBe(700); // to the caret
    expect(snu(874, 824)).toBe(824);
    expect(snu(874, 892)).toBe(824);
    expect(snu(402, 732)).toBe(700);
    // A turn that does not move the page tells only of the new size. The scroll to the caret comes after it.
    px = 667;
    window.dispatchEvent(new Event("resize"));
    expect(snu(667, 892)).toBe(700);
    expect(snu(402, 732)).toBe(700);
    const adresse = location.href;
    history.pushState(null, "", "/ny");
    expect(snu(402, 0)).toBe(0);
    beror();
    expect(snu(874, 30)).toBe(30);
    expect(snu(402, 475)).toBe(0);
    act(() => ref.current!.lukk());
    expect(snu(402, 50)).toBe(50);
    history.replaceState(null, "", adresse);
    bredde.mockRestore();
    side.slipp();
  });

  it("a navigation that does not scroll is seen at the next touch", async () => {
    const side = sideplass(0);
    const { ref } = oppsett();
    act(() => ref.current!.apne());
    const adresse = location.href;
    history.pushState(null, "", "/ny");
    beror();
    side.til(475); // the keyboard
    act(() => ref.current!.lukk());
    expect(side.er()).toBe(0);
    history.replaceState(null, "", adresse);
    side.slipp();
  });

  it("closing on the way to a new page leaves that page alone", async () => {
    const plass = vi.spyOn(window, "scrollY", "get").mockReturnValue(700);
    const rull = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const { ref } = oppsett();
    await trykk(pille());
    const adresse = location.href;
    beror();
    history.pushState(null, "", "/ny");
    en(".cw-bar-sheet-head button")!.focus();
    plass.mockReturnValue(0); // the router's scroll, before its event
    act(() => ref.current!.lukk());
    expect(rull).not.toHaveBeenCalled();
    history.replaceState(null, "", adresse);
    plass.mockRestore();
    rull.mockRestore();
  });

  it("closing removes every listener on the window, the visible part and the sheet", async () => {
    const vv = Object.assign(new EventTarget(), { width: 390, height: 844, offsetLeft: 0, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", vv);
    const { ref } = oppsett();
    const igjen: [EventTarget, string, unknown][] = [];
    /** Records what is bound through `eier`: an object of its own, or the prototype all elements share. */
    const folg = (eier: EventTarget) => {
      const { addEventListener: legg, removeEventListener: ta } = eier;
      const paa = vi.spyOn(eier, "addEventListener").mockImplementation(function (this: EventTarget, type, f, valg) {
        igjen.push([this ?? eier, type, f]);
        legg.call(this, type, f, valg);
      });
      const av = vi.spyOn(eier, "removeEventListener").mockImplementation(function (this: EventTarget, type, f, valg) {
        const i = igjen.findIndex((l) => l[0] === (this ?? eier) && l[1] === type && l[2] === f);
        if (i >= 0) igjen.splice(i, 1);
        ta.call(this, type, f, valg);
      });
      return () => { paa.mockRestore(); av.mockRestore(); };
    };
    let elementer: object = HTMLElement.prototype;
    while (!Object.hasOwn(elementer, "addEventListener")) elementer = Object.getPrototypeOf(elementer);
    const slipp = [window, vv, elementer as EventTarget].map(folg);
    try {
      await trykk(pille());
      const arket = ark()!;
      const typer = (mal: EventTarget) => igjen.filter((l) => l[0] === mal).map((l) => l[1]);
      expect(typer(window)).toEqual(expect.arrayContaining(["scroll", "resize", "touchstart", "touchend"]));
      expect(typer(arket)).toEqual(expect.arrayContaining(["touchstart", "touchmove"]));
      expect(typer(document)).toContain("focusout");
      act(() => ref.current!.lukk());
      expect([window, vv, arket].map(typer)).toEqual([[], [], []]);
      expect(typer(document)).not.toContain("focusout");
    } finally {
      slipp.reverse().forEach((f) => f());
    }
  });
});

describe("a tap in a field of the sheet", () => {
  /** A touch from y=100 through `punkter`. Returns its `touchend`: prevented means the sheet took the tap. */
  async function trykkFelt(mal: Element, punkter: number[] = [], fingre = 1) {
    let slutt: Event | undefined;
    await act(async () => {
      const vei: [string, number][] = [["touchstart", 100], ...punkter.map((y): [string, number] => ["touchmove", y])];
      for (const [type, y] of [...vei, ["touchend", 0] as const]) {
        slutt = new Event(type, { bubbles: true, cancelable: true });
        const touches = type === "touchend" ? [] : Array(fingre).fill({ clientX: 50, clientY: y });
        Object.defineProperty(slutt, "touches", { value: touches });
        mal.dispatchEvent(slutt);
      }
    });
    return slutt!;
  }

  it("focuses it without the browser's scroll, and leaves a field that has the focus alone", async () => {
    const { ref } = oppsett();
    act(() => ref.current!.apne());
    const fokus = vi.spyOn(felt()!, "focus");
    expect((await trykkFelt(felt()!, [102])).defaultPrevented).toBe(true);
    expect(fokus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(document.activeElement).toBe(felt());
    expect((await trykkFelt(felt()!)).defaultPrevented).toBe(false); // the tap that places the caret
  });

  it("goes on at the end of a kept draft, and where the caret was", async () => {
    const { ref } = oppsett();
    act(() => ref.current!.settTekst("flytt møtet"));
    act(() => ref.current!.apne());
    felt()!.setSelectionRange(0, 0); // as the browser mounts it
    await trykkFelt(felt()!);
    expect(felt()!.selectionStart).toBe(11);
    felt()!.setSelectionRange(5, 5);
    act(() => ark()!.focus());
    await trykkFelt(felt()!);
    expect(felt()!.selectionStart).toBe(5);
  });

  it("leaves a caret the user put at the start, however the field got its focus", async () => {
    const { ref } = oppsett();
    act(() => ref.current!.settTekst("flytt møtet"));
    act(() => ref.current!.apne());
    act(() => felt()!.focus()); // the browser's own focus: Tab, a mouse
    felt()!.setSelectionRange(0, 0);
    act(() => ref.current!.fokuser());
    expect(felt()!.selectionStart).toBe(0);
    act(() => ark()!.focus());
    await trykkFelt(felt()!);
    expect(felt()!.selectionStart).toBe(0);
    act(() => ref.current!.lukk());
    await trykk(pille()); // mounted anew
    felt()!.setSelectionRange(0, 0);
    act(() => ref.current!.fokuser());
    expect(felt()!.selectionStart).toBe(0);
  });

  it("⌘J on the desktop bar leaves the caret alone, with the focus in the field and without", async () => {
    vi.stubGlobal("matchMedia", (media: string) => ({
      matches: false, media, addEventListener: () => {}, removeEventListener: () => {},
    }));
    oppsett();
    skriv("hello world");
    act(() => felt()!.focus());
    for (const mist of [false, true]) {
      felt()!.setSelectionRange(0, 0);
      if (mist) act(() => felt()!.blur());
      await tast(document, { key: "j", ctrlKey: true });
      expect([document.activeElement === felt(), felt()!.selectionStart]).toEqual([true, 0]);
    }
  });

  it("gives an app's field its one click, and leaves a readonly one alone", async () => {
    const klikk = vi.fn();
    const eget = <input id="eget" onClick={klikk} onTouchEnd={(e) => e.preventDefault()} />;
    const felter = <><input id="sok" type="email" onClick={klikk} /><input id="dato" readOnly />{eget}</>;
    const { ref } = oppsett({ arkHoyre: felter });
    act(() => ref.current!.apne());
    expect((await trykkFelt(en("#sok")!)).defaultPrevented).toBe(true);
    expect(klikk).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(en("#sok"));
    expect((await trykkFelt(en("#dato")!)).defaultPrevented).toBe(false);
    // A tap the app has taken itself is the app's.
    act(() => ark()!.focus());
    await trykkFelt(en("#eget")!);
    expect(klikk).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(ark());
    // A field outside the sheet is never the sheet's, even if the last touch in the sheet did not end there.
    const ute = document.body.appendChild(document.createElement("input"));
    const start = Object.assign(new Event("touchstart", { bubbles: true }), { touches: [{ clientX: 1, clientY: 1 }] });
    felt()!.dispatchEvent(start);
    const slutt = Object.assign(new Event("touchend", { bubbles: true, cancelable: true }), { touches: [] });
    ute.dispatchEvent(slutt);
    expect(slutt.defaultPrevented).toBe(false);
  });

  it("Stop and Send move the focus without the browser's scroll too", async () => {
    oppsett();
    await spor();
    const [iFelt, iArk] = [vi.spyOn(felt()!, "focus"), vi.spyOn(ark()!, "focus")];
    await trykk(en('[data-stopp="true"]'));
    expect(iFelt).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    skriv("En til");
    act(() => en<HTMLButtonElement>(".cw-bar-send")!.focus());
    await trykk(en(".cw-bar-send"));
    expect(iArk).toHaveBeenCalledWith({ preventScroll: true });
    expect(iArk.mock.calls.every(([v]) => v?.preventScroll)).toBe(true);
  });

  it("does not take a drag, a pinch, a button, or a control that needs its click", async () => {
    const { ref } = oppsett({
      feltVerktoy: <button type="button" id="mik">Mik</button>,
      arkHoyre: <input type="checkbox" id="kryss" />,
      startforslag: ["w fre"],
    });
    act(() => ref.current!.apne());
    expect((await trykkFelt(felt()!, [120, 160])).defaultPrevented).toBe(false);
    expect((await trykkFelt(felt()!, [], 2)).defaultPrevented).toBe(false);
    for (const css of ["#mik", "#kryss", ".cw-bar-send", ".cw-bar-start button"]) {
      expect((await trykkFelt(en(css)!)).defaultPrevented, css).toBe(false);
    }
    expect(document.activeElement).toBe(ark());
  });
});

describe("the status capsule", () => {
  it("runs with title and time, then ✓ until the sheet opens", async () => {
    const { ref, slutt } = oppsett();
    await spor();
    expect(kapsel()).toBeNull();
    vi.useFakeTimers({ now: Date.now() });
    act(() => ref.current!.lukk());
    expect(kapsel()!.dataset.tilstand).toBe("jobber");
    expect(kapsel()!.querySelector(".cw-bar-dot")).not.toBeNull();
    act(() => { vi.advanceTimersByTime(62_000); });
    expect(kapsel()!.textContent).toMatch(/^Jobber1:0[123]$/);
    vi.useRealTimers();
    await slutt[0]!({ type: "ferdig" });
    expect(kapsel()!.dataset.tilstand).toBe("ferdig");
    expect(kapsel()!.getAttribute("aria-label")).toBe("Ferdig: Hva er neste steg?");
    await trykk(kapsel());
    expect(ark()).not.toBeNull();
    // To read, not to write: no keyboard.
    expect(document.activeElement).toBe(ark());
    act(() => ref.current!.lukk());
    expect(kapsel()).toBeNull();
  });

  it("a failed answer does not get a ✓", async () => {
    const { ref, slutt } = oppsett();
    await spor();
    act(() => ref.current!.lukk());
    await slutt[0]!({ type: "feil", melding: "Fikk ikke svar." });
    expect(kapsel()!.dataset.tilstand).toBe("feil");
    expect(kapsel()!.getAttribute("aria-label")).toBe("Feilet: Hva er neste steg?");
    expect(kapsel()!.textContent).toBe("!Feilet");
  });

  it("says the state in one short word that always fits, and keeps the question in its name", async () => {
    const { ref, slutt } = oppsett();
    await spor("Et langt spørsmål om noe som ikke får plass i en kapsel på en smal telefon");
    act(() => ref.current!.lukk());
    expect(kapsel()!.textContent).toMatch(/^Jobber\d:\d\d$/);
    expect(kapsel()!.getAttribute("aria-label")).toMatch(/^Jobber: Et langt spørsmål/);
    await slutt[0]!({ type: "ferdig" });
    expect(kapsel()!.textContent).toBe("Ferdig");
    expect(kapsel()!.getAttribute("aria-label")).toMatch(/^Ferdig: Et langt spørsmål/);
  });

  it("is not cut by a share of the pill, and drops the clock before the word on a narrow pill", () => {
    const css = readFileSync("bar/bar.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/\.cw-bar-capsule\s*\{[^}]*max-width:\s*58%/);
    // The clock wraps out of the capsule when it does not fit beside the word, so the word is never the one lost.
    expect(css).toMatch(/\.cw-bar-capsule\s*\{[^}]*flex-wrap:\s*wrap[^}]*overflow:\s*hidden/);
  });

  it("shows the placeholder beside a capsule whole or not at all, by wrapping and not by a container", () => {
    const css = readFileSync("bar/bar.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    // A container would give a pill that sits in a shrink-to-fit parent no width (innebygd): none may be used.
    expect(css).not.toMatch(/container-type/);
    expect(css).not.toMatch(/@container/);
    expect(css).toMatch(/:has\(\.cw-bar-capsule\) \.cw-bar-pill\s*\{[^}]*flex-wrap:\s*wrap[^}]*overflow:\s*hidden/);
  });

  it("an answer that ends in the open sheet, or is stopped, leaves none", async () => {
    const { ref, slutt } = oppsett();
    await spor();
    await slutt[0]!({ type: "ferdig" });
    act(() => ref.current!.lukk());
    expect(kapsel()).toBeNull();
    await spor("En til");
    await trykk(en('[data-stopp="true"]'));
    act(() => ref.current!.lukk());
    expect(kapsel()).toBeNull();
  });
});

describe("several conversations (BarTraad.id)", () => {
  /** An app that stores by id and shows the one the user chose, as docs/bar-contract.md says. */
  function app() {
    const s = styrtSend();
    const ref = createRef<AiBarHandle>();
    let velg: (id: string) => void = () => {};
    let lager: Record<string, BarTraad> = {};
    let endre: (id: string, f: (t: BarTraad) => BarTraad) => void = () => {};
    function App() {
      const [alle, settAlle] = useState<Record<string, BarTraad>>({});
      const [vist, settVist] = useState("a");
      velg = settVist;
      endre = (id, f) => settAlle((alt) => ({ ...alt, [id]: f(alt[id]!) }));
      lager = alle;
      return (
        <AiBar tolkKommando={tolk} send={s.send} kontekst={KONTEKST} ref={ref} onVelgSamtale={settVist}
          traad={alle[vist] ?? tomme[vist]!} onTraadEndret={(t) => settAlle((f) => ({ ...f, [t.id!]: t }))} />
      );
    }
    const tomme: Record<string, BarTraad> = { a: { id: "a", turer: [] }, b: { id: "b", turer: [] } };
    act(() => rot.render(<App />));
    return { ...s, ref, velg: (id: string) => act(() => velg(id)),
      endre: (...a: Parameters<typeof endre>) => act(() => endre(...a)),
      lager: () => lager };
  }
  const tilstand = (t: BarTraad | undefined) => t?.turer.map((x) => x.tilstand);

  it("showing another conversation keeps the answer running and reports it by id", async () => {
    const { velg, lager, slutt, signaler, send } = app();
    await spor("Første");
    velg("b");
    expect(en(".cw-bar-turn")).toBeNull();
    expect(signaler[0]!.aborted).toBe(false);
    // The other conversation is free to ask, and runs at the same time.
    await spor("Andre");
    expect(send).toHaveBeenCalledTimes(2);
    await slutt[0]!({ type: "ferdig", id: "svar-a" });
    expect(tilstand(lager().a)).toEqual(["ferdig"]);
    expect(tilstand(lager().b)).toEqual(["strommer"]);
    velg("a");
    expect(en(".cw-bar-svar")?.textContent).toContain("Halvt");
  });

  it("back in a running conversation it still streams, and Stop stops only that one", async () => {
    const { velg, signaler, lager } = app();
    await spor("Første");
    velg("b");
    await spor("Andre");
    velg("a");
    expect(en('.cw-bar-message[data-tilstand="strommer"]')).not.toBeNull();
    await trykk(en('[data-stopp="true"]'));
    expect(signaler.map((s) => s.aborted)).toEqual([true, false]);
    expect([tilstand(lager().a), tilstand(lager().b)]).toEqual([["stoppet"], ["strommer"]]);
  });

  it("the app can stop a conversation that is not shown, and then forget it", async () => {
    const { velg, lager, signaler, ref } = app();
    await spor("Første");
    velg("b");
    act(() => ref.current!.stopp("a"));
    expect(signaler[0]!.aborted).toBe(true);
    expect(tilstand(lager().a)).toEqual(["stoppet"]);
    act(() => ref.current!.lukk());
    expect(kapsel()).toBeNull();
  });

  it("nothing is reported about a conversation after `stopp`, so the app can delete it", async () => {
    const onTraadEndret = vi.fn();
    const send: Send<K> = async function* (_m, _k, signal) {
      await new Promise((_, nei) => signal.addEventListener("abort", () => nei(new DOMException("", "AbortError"))));
      yield { type: "ferdig" };
    };
    const { ref } = oppsett({ send, onTraadEndret, traad: { id: "a", turer: [] } });
    await spor();
    act(() => ref.current!.stopp("a"));
    expect(tilstand(onTraadEndret.mock.lastCall![0])).toEqual(["stoppet"]);
    const antall = onTraadEndret.mock.calls.length;
    await act(async () => { await new Promise((f) => setTimeout(f, 5)); });
    expect(onTraadEndret).toHaveBeenCalledTimes(antall);
  });

  it("`stopp` also takes an ended answer out of the capsule", async () => {
    const { velg, slutt, ref } = app();
    await spor("Første");
    velg("b");
    act(() => ref.current!.lukk());
    await slutt[0]!({ type: "ferdig" });
    expect(kapsel()!.dataset.tilstand).toBe("ferdig");
    act(() => ref.current!.stopp("a"));
    expect(kapsel()).toBeNull();
  });

  it("a bar that goes away reports its running answers as stopped", async () => {
    const onTraadEndret = vi.fn();
    const { signaler } = oppsett({ onTraadEndret, traad: { id: "a", turer: [] } });
    await spor();
    act(() => rot.render(null));
    expect(signaler[0]!.aborted).toBe(true);
    expect(tilstand(onTraadEndret.mock.lastCall![0])).toEqual(["stoppet"]);
  });

  it("a bar hidden and shown again (React Activity) is not stuck on the answer it lost", async () => {
    const s = styrtSend();
    const vis = (mode: "visible" | "hidden") => act(async () => rot.render(
      <Activity mode={mode}><AiBar tolkKommando={tolk} send={s.send} kontekst={KONTEKST} /></Activity>));
    await vis("visible");
    await spor();
    await vis("hidden");
    await vis("visible");
    expect(en('[data-stopp="true"]')).toBeNull();
    expect(en('[data-tilstand="stoppet"]')).not.toBeNull();
    await spor("En til");
    expect(s.send).toHaveBeenCalledTimes(2);
  });

  it("an answer goes on when the app takes over the thread half way", async () => {
    const s = styrtSend();
    const tegn = (mer: Partial<AiBarProps<K>>) => act(async () => rot.render(
      <AiBar tolkKommando={tolk} send={s.send} kontekst={KONTEKST} {...mer} />));
    await tegn({});
    await spor();
    await tegn({ traad: { turer: [] }, onTraadEndret: () => {} });
    expect(s.signaler[0]!.aborted).toBe(false);
  });

  it("a bar that goes away also stops an answer from before the thread had an id", async () => {
    const s = styrtSend();
    const tegn = (traad: BarTraad) => act(async () => rot.render(
      <AiBar tolkKommando={tolk} send={s.send} kontekst={KONTEKST} traad={traad} onTraadEndret={() => {}} />));
    await tegn({ turer: [] });
    await spor();
    await tegn({ id: "b", turer: [] });
    act(() => rot.render(null));
    expect(s.signaler[0]!.aborted).toBe(true);
  });

  it("keeps what the app changed in a running thread when another one is shown", async () => {
    const { velg, lager, slutt, endre } = app();
    await spor("Første");
    endre("a", (t) => ({ ...t, turer: t.turer.map((x) => ({ ...x, sporsmal: "Rettet" })) }));
    velg("b");
    await slutt[0]!({ type: "ferdig" });
    expect(lager().a!.turer[0]).toMatchObject({ sporsmal: "Rettet", tilstand: "ferdig" });
  });

  it("ryddTraad settles a stored thread that has no stream behind it", () => {
    const tur = { id: "1", sporsmal: "?", statuser: [], tekst: "Halvt", data: [], tilstand: "strommer" as const };
    expect(tilstand(ryddTraad({ id: "a", turer: [tur, { ...tur, id: "2", tilstand: "ferdig" }] })))
      .toEqual(["stoppet", "ferdig"]);
  });

  it("«Stopp det før du spør igjen» stays with the conversation it is about", async () => {
    const { velg } = app();
    await spor("Første");
    await spor("For tidlig");
    expect(vert.textContent).toContain("Stopp det før du spør igjen");
    velg("b");
    expect(vert.textContent).not.toContain("Stopp det før du spør igjen");
  });

  it("the capsule counts them, and opens the one that ended", async () => {
    const { velg, ref, slutt } = app();
    await spor("Første");
    velg("b");
    await spor("Andre");
    act(() => ref.current!.lukk());
    expect(kapsel()!.textContent).toMatch(/^2 jobber/);
    await slutt[0]!({ type: "ferdig" });
    expect(kapsel()!.textContent).toBe("Ferdig");
    expect(kapsel()!.getAttribute("aria-label")).toBe("Ferdig: Første");
    await trykk(kapsel());
    expect(en(".cw-bar-message")?.textContent).toBe("Første");
    act(() => ref.current!.lukk());
    expect(kapsel()!.textContent).toMatch(/^Jobber/);
    expect(kapsel()!.getAttribute("aria-label")).toBe("Jobber: Andre");
  });
});

describe("the pill's short text", () => {
  it("has both texts in the markup and the long one as its name when the app gives a short one", () => {
    oppsett({ tekster: { mobilPille: "Skriv eller spør", mobilPilleKort: "Spør AI" } });
    expect(pille()!.getAttribute("aria-label")).toBe("Skriv eller spør");
    expect(pille()!.querySelector(".cw-bar-pill-lang")?.textContent).toBe("Skriv eller spør");
    expect(pille()!.querySelector(".cw-bar-pill-kort")?.textContent).toBe("Spør AI");
  });

  it("is as before without one: the long text only, and the same name", () => {
    oppsett({ tekster: { mobilPille: "Skriv eller spør" } });
    expect(pille()!.querySelectorAll("span")).toHaveLength(1);
    expect(pille()!.textContent).toBe("Skriv eller spør");
    expect(pille()!.getAttribute("aria-label")).toBe("Skriv eller spør");
  });

  it("always has its name: a narrow pill with a capsule hides the text, the name stays", async () => {
    const { ref } = oppsett();
    await spor("Hva er neste steg?");
    act(() => ref.current!.lukk());
    expect(kapsel()).not.toBeNull();
    expect(pille()!.getAttribute("aria-label")).toBe("Skriv eller spør");
  });

  it("swaps them by CSS under 360px, with no script", () => {
    const css = readFileSync("bar/bar.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/@media \(max-width: 359\.98px\)\s*\{[^@]*cw-bar-pill-kort\s*\{[^}]*display:\s*block/);
  });
});

describe("the sheet body", () => {
  it("clips what it holds, so the start block cannot stand out over the hint in a body of no height", () => {
    const css = readFileSync("bar/bar.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/\.cw-bar-sheet-body\s*\{[^}]*overflow:\s*hidden/);
  });
});

describe("slots and start chips", () => {
  it("draws the mic before Send and the head controls on each side of the title", async () => {
    oppsett({
      feltVerktoy: <button type="button" id="mik">Dikter</button>,
      arkVenstre: <button type="button" id="meny">Nylige</button>, arkHoyre: <button type="button" id="ny">Ny</button>,
    });
    await trykk(pille());
    expect([...en(".cw-bar-sheet-head")!.querySelectorAll("button, b")].map((x) => x.id || x.textContent
      || x.getAttribute("aria-label"))).toEqual(["meny", "Samtale", "ny", "Lukk"]);
    expect([...en(".cw-bar-composer")!.querySelectorAll("button")].map((x) => x.id || x.ariaLabel
      || x.getAttribute("aria-label"))).toEqual(["mik", "Send"]);
  });

  it("a chip fills the field, focuses it and sends nothing", async () => {
    const { send } = oppsett({ startforslag: ["w fre", { tekst: "gjør research på oppgavene", etikett: "Research" }] });
    await trykk(pille());
    const brikker = () => [...vert.querySelectorAll<HTMLButtonElement>(".cw-bar-start button")];
    expect(brikker().map((b) => b.textContent)).toEqual(["w fre", "Research"]);
    await trykk(brikker()[1]!);
    expect(felt()!.value).toBe("gjør research på oppgavene");
    expect(document.activeElement).toBe(felt());
    expect(send).not.toHaveBeenCalled();
    // Another choice is open until the user writes something: a tap never replaces their text.
    await trykk(brikker()[0]!);
    expect(felt()!.value).toBe("w fre");
    skriv("w fre og");
    expect(brikker()).toEqual([]);
  });

  it("no chips once the thread has a turn", async () => {
    oppsett({ startforslag: ["w fre"] });
    await spor();
    expect(en(".cw-bar-start")).toBeNull();
  });

  it("leggTilTekst adds dictated text, also while the sheet is hidden", async () => {
    const { ref } = oppsett();
    act(() => ref.current!.leggTilTekst(" Ring Kari "));
    act(() => ref.current!.leggTilTekst("i morgen"));
    act(() => ref.current!.leggTilTekst(" "));
    await trykk(pille());
    expect(felt()!.value).toBe("Ring Kari i morgen");
  });
});

describe("dialog focus and Esc", () => {
  it("Tab goes round inside the sheet", async () => {
    oppsett({ arkVenstre: <button type="button" id="meny">Nylige</button> });
    await trykk(pille());
    skriv("x");
    const send = en('[aria-label="Send"]')!;
    act(() => send.focus());
    await tast(send, { key: "Tab" });
    expect(document.activeElement?.id).toBe("meny");
    await tast(document.activeElement!, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(send);
    act(() => ark()!.focus());
    await tast(ark()!, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(send);
  });

  it("the focus returns to the pill, unless the app has moved it", async () => {
    const { ref } = oppsett();
    await trykk(pille());
    await trykk(en('[aria-label="Lukk"]'));
    expect(document.activeElement).toBe(pille());
    await trykk(pille());
    const annet = document.body.appendChild(document.createElement("input"));
    act(() => { ref.current!.lukk(); annet.focus(); });
    expect(document.activeElement).toBe(annet);
  });

  it("the pill does not take the focus on mount", () => {
    oppsett();
    expect(document.activeElement).toBe(document.body);
  });

  it("apne opens to read: the field is not focused", () => {
    const { ref } = oppsett();
    act(() => ref.current!.apne());
    expect(document.activeElement).toBe(ark());
  });

  it("a button that goes away on its own click leaves the focus in the sheet", async () => {
    const { slutt } = oppsett();
    await spor();
    await slutt[0]!({ type: "feil", melding: "Fikk ikke svar." });
    const igjen = [...vert.querySelectorAll("button")].find((b) => b.textContent === "Prøv igjen")!;
    act(() => igjen.focus());
    await trykk(igjen);
    expect(document.activeElement).toBe(document.body);
    await tast(document.body, { key: "Tab" });
    expect(ark()!.contains(document.activeElement)).toBe(true);
    act(() => (document.activeElement as HTMLElement).blur());
    await tast(document.body, { key: "Escape" });
    expect(ark()).not.toBeNull(); // the user's own way out of the bar is not undone
  });

  it("Shift+Tab after such a button goes to the sheet's last control, not to the page behind", async () => {
    const { slutt } = oppsett();
    await spor();
    await slutt[0]!({ type: "feil", melding: "Fikk ikke svar." });
    const igjen = [...vert.querySelectorAll("button")].find((b) => b.textContent === "Prøv igjen")!;
    act(() => igjen.focus());
    await trykk(igjen);
    await tast(document.body, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(en('[data-stopp="true"]'));
  });

  it("Esc hides only when the focus is inside the bar", async () => {
    oppsett();
    await trykk(pille());
    const popover = document.body.appendChild(document.createElement("input"));
    act(() => popover.focus());
    await tast(popover, { key: "Escape" });
    expect(ark()).not.toBeNull();
    act(() => felt()!.focus());
    await tast(felt()!, { key: "Escape" });
    expect(ark()).toBeNull();
  });
});

it("the bar paints no ground of its own: it stands on the app's surface", () => {
  const stil = document.head.appendChild(document.createElement("style"));
  stil.textContent = readFileSync("bar/bar.css", "utf8");
  oppsett();
  expect(getComputedStyle(en(".cw-bar")!).backgroundColor).toBe("rgba(0, 0, 0, 0)");
  expect(stil.textContent).not.toContain("var(--page)");
  stil.remove();
});

describe("desktop focus", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", (media: string) => ({
    matches: false, media, addEventListener: () => {}, removeEventListener: () => {},
  })));

  it("fokuser scrolls the bar into view", () => {
    const { ref } = oppsett();
    const fokus = vi.spyOn(felt()!, "focus");
    act(() => ref.current!.fokuser());
    expect(fokus.mock.calls.every(([v]) => !v?.preventScroll)).toBe(true);
    expect(fokus).toHaveBeenCalled();
  });

  it("the focus stays in the bar after a click on Send, and a click in the thread can take it", async () => {
    oppsett();
    skriv("Hva?");
    const send = en('[aria-label="Send"]')!;
    act(() => send.focus());
    await trykk(send);
    expect(document.activeElement).toBe(felt());
    expect(en(".cw-bar")!.tabIndex).toBe(-1); // what a browser focuses for a click on plain text inside it
    act(() => en(".cw-bar")!.focus());
    await tast(document.activeElement!, { key: "Escape" });
    expect(en(".cw-bar-turn")).toBeNull();
  });
});

describe("no desktop frame on a phone", () => {
  it("the first render in the browser is the pill, with no sheet", () => {
    const flater: (string | null | undefined)[] = [];
    const Spion = () => { flater.push(en("[data-flate]")?.getAttribute("data-flate")); return null; };
    oppsett({ kontekstChip: <Spion /> });
    expect(en("[data-flate]")?.getAttribute("data-flate")).toBe("mobil");
    // The chip is drawn in the desktop bar and the sheet only: neither was ever put in the document.
    expect(flater).toEqual([]);
  });

  it("the server's desktop markup is hidden on a phone until React takes over", async () => {
    const props = { tolkKommando: tolk, send: styrtSend().send, kontekst: KONTEKST };
    act(() => rot.unmount());
    vert.remove();
    vert = document.body.appendChild(document.createElement("div"));
    vert.innerHTML = renderToString(<AiBar {...props} />);
    expect(en("[data-hydrert]")?.getAttribute("data-flate")).toBe("desktop");
    expect(en("style")?.textContent).toBe("@media (max-width: 759.98px){.cw-bar[data-hydrert]{display:none}}");
    const feil = vi.spyOn(console, "error").mockImplementation(() => {});
    await act(async () => { rot = hydrateRoot(vert, <AiBar {...props} />); });
    expect(feil).not.toHaveBeenCalled();
    expect(pille()).not.toBeNull();
    expect(ark()).toBeNull();
    expect(en("style")).toBeNull();
    feil.mockRestore();
  });
});

describe("the capsule for a screen reader", () => {
  const sr = () => vert.querySelector(".cw-bar-sr");

  it("says the finished or failed state once in a polite live region, and not every tick of the clock", async () => {
    vi.useFakeTimers();
    const { ref, slutt } = oppsett();
    await spor("Hva er neste steg?");
    act(() => ref.current!.lukk());
    expect(sr()!.getAttribute("role")).toBe("status");
    expect(sr()!.textContent).toBe("");
    const tekster: string[] = [];
    new MutationObserver(() => tekster.push(sr()!.textContent ?? "")).observe(sr()!, { childList: true, characterData: true, subtree: true });
    act(() => void vi.advanceTimersByTime(3000));
    expect(tekster).toEqual([]);
    await slutt[0]!({ type: "ferdig" });
    await act(async () => {});
    expect(sr()!.textContent).toBe("Ferdig: Hva er neste steg?");
  });

  it("says «Feilet» for a failed answer", async () => {
    const { ref, slutt } = oppsett();
    await spor("Hva er neste steg?");
    act(() => ref.current!.lukk());
    await slutt[0]!({ type: "feil", melding: "x" });
    await act(async () => {});
    expect(sr()!.textContent).toBe("Feilet: Hva er neste steg?");
  });
});
