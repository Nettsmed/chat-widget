// @vitest-environment jsdom
// What an app with its own bottom bar needs: the pill in normal flow (`pille="innebygd"`), no ⌘J hint when the bar
// binds no shortcuts, and callbacks for open state (`onApenEndret`) and the field's text (`onTekstEndret`).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, type AiBarHandle, type AiBarProps, type BarHendelse, type Send, type TolkKommando } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type K = { side: string };
const KONTEKST: K = { side: "test" };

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
  vi.unstubAllGlobals();
});

const tolk: TolkKommando<K> = (tekst) => {
  const t = tekst.trim();
  if (!t) return { slag: "tom" };
  if (t.startsWith("w")) return { slag: "grep", beskrivelse: "Venter på", kjor: async () => ({ ok: true }) };
  return { slag: "ai", tekst: t };
};

async function* strom(...hendelser: BarHendelse[]): AsyncGenerator<BarHendelse> {
  yield* hendelser;
}
const svar: Send<K> = () => strom({ type: "tekst", delta: "Hei" }, { type: "ferdig", id: "s1" });

function oppsett(ekstra: Partial<AiBarProps<K>> = {}) {
  const ref = createRef<AiBarHandle>();
  act(() => rot.render(<AiBar tolkKommando={tolk} send={svar} kontekst={KONTEKST} ref={ref} {...ekstra} />));
  return ref;
}

const felt = () => vert.querySelector("textarea") as HTMLTextAreaElement | null;
const pille = () => vert.querySelector(".cw-bar-pill");
const snarveiKbd = () => [...vert.querySelectorAll(".cw-bar-composer kbd")].filter((k) => k.textContent === "⌘J");

/** Types into the field as a user would. */
function skriv(tekst: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), tekst);
    felt()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function enter() {
  await act(async () => {
    felt()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}

const tast = (init: KeyboardEventInit) =>
  act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });

/** Makes every `matchMedia` query match, so the bar renders its mobile pill. */
function mobilBredde() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
}

describe("AiBar: pille", () => {
  it("renders the floating pill by default, without the inline class", () => {
    mobilBredde();
    oppsett();
    expect(pille()).not.toBeNull();
    expect(pille()!.classList.contains("cw-bar-pill--innebygd")).toBe(false);
  });

  it('pille="innebygd" renders the pill with cw-bar-pill--innebygd', () => {
    mobilBredde();
    oppsett({ pille: "innebygd" });
    expect(pille()).not.toBeNull();
    expect(pille()!.classList.contains("cw-bar-pill--innebygd")).toBe(true);
  });
});

describe("AiBar: ⌘J hint", () => {
  it("shows the ⌘J kbd on desktop by default", () => {
    oppsett();
    expect(snarveiKbd()).toHaveLength(1);
  });

  it("shows no ⌘J kbd with snarveier={false}", () => {
    oppsett({ snarveier: false });
    expect(felt()).not.toBeNull();
    expect(snarveiKbd()).toHaveLength(0);
  });
});

describe("AiBar: onApenEndret", () => {
  it("is not called on mount on desktop", () => {
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    expect(onApenEndret).not.toHaveBeenCalled();
  });

  it("is not called when the mobile switch closes the bar on mount", () => {
    mobilBredde();
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    expect(pille()).not.toBeNull();
    expect(onApenEndret).not.toHaveBeenCalled();
  });

  it("fires false when Esc hides the thread and true when ⌘J shows it (desktop)", () => {
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    // Focus outside the bar: Esc belongs to whatever has it (0.17.0).
    tast({ key: "Escape" });
    expect(onApenEndret).not.toHaveBeenCalled();
    act(() => felt()!.focus());
    tast({ key: "Escape" });
    expect(onApenEndret).toHaveBeenLastCalledWith(false);
    tast({ key: "j", metaKey: true });
    expect(onApenEndret).toHaveBeenLastCalledWith(true);
    expect(onApenEndret).toHaveBeenCalledTimes(2);
  });

  it("fires true when the pill opens the sheet and false when it closes (mobile)", () => {
    mobilBredde();
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    act(() => (pille() as HTMLButtonElement).click());
    expect(vert.querySelector(".cw-bar-sheet")).not.toBeNull();
    expect(onApenEndret).toHaveBeenLastCalledWith(true);
    act(() => (vert.querySelector(".cw-bar-sheet-head button") as HTMLButtonElement).click());
    expect(vert.querySelector(".cw-bar-sheet")).toBeNull();
    expect(onApenEndret).toHaveBeenLastCalledWith(false);
    expect(onApenEndret).toHaveBeenCalledTimes(2);
  });
});

describe("AiBar: onTekstEndret", () => {
  it("fires on typing", () => {
    const onTekstEndret = vi.fn();
    oppsett({ onTekstEndret });
    skriv("hei");
    expect(onTekstEndret).toHaveBeenLastCalledWith("hei");
  });

  it("fires on settTekst", () => {
    const onTekstEndret = vi.fn();
    const ref = oppsett({ onTekstEndret });
    act(() => ref.current!.settTekst("w fre"));
    expect(onTekstEndret).toHaveBeenLastCalledWith("w fre");
  });

  it("fires with an empty text when the field clears after send", async () => {
    const onTekstEndret = vi.fn();
    oppsett({ onTekstEndret });
    skriv("hva haster?");
    await enter();
    expect(felt()!.value).toBe("");
    expect(onTekstEndret.mock.calls.map((c) => c[0])).toEqual(["hva haster?", ""]);
  });

  it("uses the latest callback without the app memoizing it", () => {
    const forste = vi.fn();
    const andre = vi.fn();
    oppsett({ onTekstEndret: forste });
    const ref = oppsett({ onTekstEndret: andre });
    act(() => ref.current!.settTekst("x"));
    expect(forste).not.toHaveBeenCalled();
    expect(andre).toHaveBeenCalledWith("x");
  });
});
