// @vitest-environment jsdom
// The app's handle on the bar: `ref` sets the text and focuses the field, `snarveier={false}` leaves ⌘J and Esc
// to the app.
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
const hint = () => vert.querySelector(".cw-bar-hint");

/** Sends a question so the thread shows, then moves focus off the field. */
async function sporOgBlur() {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), "hva haster?");
    felt()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    felt()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  act(() => felt()!.blur());
}

const tast = (init: KeyboardEventInit) =>
  act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });

/** Makes every `matchMedia` query match, so the bar renders its mobile pill. */
function mobilBredde() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
}

describe("AiBar: ref handle", () => {
  it("settTekst shows the text in the field and reads the hint again", () => {
    const ref = oppsett();
    expect(hint()?.hasAttribute("hidden")).toBe(true);
    act(() => ref.current!.settTekst("w fre"));
    expect(felt()!.value).toBe("w fre");
    expect(hint()?.textContent).toContain("Venter på");
    act(() => ref.current!.settTekst("x"));
    expect(felt()!.value).toBe("x");
    expect(hint()?.textContent).not.toContain("Venter på");
  });

  it("fokuser focuses the field", () => {
    const ref = oppsett();
    expect(document.activeElement).not.toBe(felt());
    act(() => ref.current!.fokuser());
    expect(document.activeElement).toBe(felt());
  });

  it("fokuser opens the sheet under the mobile width and focuses its field", () => {
    mobilBredde();
    const ref = oppsett();
    expect(vert.querySelector(".cw-bar-pill")).not.toBeNull();
    expect(vert.querySelector(".cw-bar-sheet")).toBeNull();
    act(() => ref.current!.fokuser());
    expect(vert.querySelector(".cw-bar-sheet")).not.toBeNull();
    expect(document.activeElement).toBe(felt());
  });
});

describe("AiBar: snarveier", () => {
  it("snarveier={false} binds neither ⌘J nor Esc on document", async () => {
    oppsett({ snarveier: false });
    await sporOgBlur();
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
    tast({ key: "j", metaKey: true });
    tast({ key: "j", ctrlKey: true });
    expect(document.activeElement).not.toBe(felt());
    tast({ key: "Escape" });
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
  });

  it("by default ⌘J focuses the field and Esc hides the thread", async () => {
    oppsett();
    await sporOgBlur();
    tast({ key: "j", metaKey: true });
    expect(document.activeElement).toBe(felt());
    tast({ key: "Escape" });
    expect(vert.querySelector(".cw-bar-thread")).toBeNull();
  });
});
