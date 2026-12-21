// @vitest-environment jsdom
// `lukk()` on the handle: what Esc does, reported through `onApenEndret(false)`.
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

const tolk: TolkKommando<K> = (tekst) => (tekst.trim() ? { slag: "ai", tekst: tekst.trim() } : { slag: "tom" });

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

/** Sends a question so the thread shows. */
async function spor() {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), "hva haster?");
    felt()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    felt()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}

/** Makes every `matchMedia` query match, so the bar renders its mobile pill. */
function mobilBredde() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
}

describe("AiBar: ref.lukk", () => {
  it("hides the desktop thread and calls onApenEndret(false)", async () => {
    const onApenEndret = vi.fn();
    const ref = oppsett({ onApenEndret });
    await spor();
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
    act(() => ref.current!.lukk());
    expect(vert.querySelector(".cw-bar-thread")).toBeNull();
    expect(onApenEndret).toHaveBeenCalledTimes(1);
    expect(onApenEndret).toHaveBeenLastCalledWith(false);
  });

  it("closes the mobile sheet and calls onApenEndret(false)", () => {
    mobilBredde();
    const onApenEndret = vi.fn();
    const ref = oppsett({ onApenEndret });
    act(() => ref.current!.fokuser());
    expect(vert.querySelector(".cw-bar-sheet")).not.toBeNull();
    act(() => ref.current!.lukk());
    expect(vert.querySelector(".cw-bar-sheet")).toBeNull();
    expect(vert.querySelector(".cw-bar-pill")).not.toBeNull();
    expect(onApenEndret).toHaveBeenLastCalledWith(false);
    expect(onApenEndret).toHaveBeenCalledTimes(2);
  });

  it("does nothing when the bar is already closed", () => {
    mobilBredde();
    const onApenEndret = vi.fn();
    const ref = oppsett({ onApenEndret });
    act(() => ref.current!.lukk());
    expect(onApenEndret).not.toHaveBeenCalled();
  });
});
