// @vitest-environment jsdom
// `lukk()` on the handle: what Esc does, reported through `onApenEndret(false)`.
// And closing with the mouse: ✕ over the thread, a click in the field that brings it back, and `storreKnapp`.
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

const knapp = (navn: string) => vert.querySelector<HTMLButtonElement>(`button[aria-label="${navn}"]`);
const traad = () => vert.querySelector<HTMLElement>(".cw-bar-thread");
const trykk = async (el: HTMLElement) => act(async () => { el.click(); });

describe("AiBar: ✕ over the thread", () => {
  it("closes it, reports onApenEndret(false), and puts the focus in the field with its text kept", async () => {
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    await spor();
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    act(() => {
      setter?.call(felt(), "et halvt spørsmål");
      felt()!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => felt()!.blur());
    await trykk(knapp("Lukk")!);
    expect(traad()).toBeNull();
    expect(onApenEndret).toHaveBeenCalledTimes(1);
    expect(onApenEndret).toHaveBeenLastCalledWith(false);
    expect(document.activeElement).toBe(felt());
    expect(felt()!.value).toBe("et halvt spørsmål");
  });

  it("is last in its row, also with a page of its own and «Større»", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
    oppsett({ onEgenSide: () => {} });
    await spor();
    expect([...vert.querySelectorAll(".cw-bar-thread-topp button")].map((b) => b.getAttribute("aria-label")))
      .toEqual(["Åpne på egen side", "Større", "Lukk"]);
    vi.restoreAllMocks();
  });
});

describe("AiBar: a click in the field brings the conversation back", () => {
  it("shows the same thread, with the focus in the field", async () => {
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    await spor();
    const for1 = traad()!.textContent;
    await trykk(knapp("Lukk")!);
    act(() => felt()!.blur());
    act(() => { felt()!.focus(); felt()!.click(); });
    expect(traad()!.textContent).toBe(for1);
    expect(document.activeElement).toBe(felt());
    expect(onApenEndret).toHaveBeenCalledTimes(2);
    expect(onApenEndret).toHaveBeenLastCalledWith(true);
  });

  it("focus alone does not open it: Tab to the field, or Esc putting the focus back", async () => {
    const onApenEndret = vi.fn();
    oppsett({ onApenEndret });
    await spor();
    await trykk(knapp("Lukk")!);
    act(() => felt()!.blur());
    act(() => felt()!.focus());
    expect(traad()).toBeNull();
    act(() => { felt()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    act(() => felt()!.focus());
    expect(traad()).toBeNull();
    expect(onApenEndret).toHaveBeenCalledTimes(1);
  });

  it("says nothing to the app when there is no conversation to show", async () => {
    const onApenEndret = vi.fn();
    const ref = oppsett({ onApenEndret });
    act(() => ref.current!.lukk());
    onApenEndret.mockClear();
    await trykk(felt()!);
    expect(onApenEndret).not.toHaveBeenCalled();
  });
});

describe("AiBar: closing and reopening a running answer", () => {
  it("never stops it: it goes on while hidden and is there when the field is clicked", async () => {
    let videre = () => {};
    const port = new Promise<void>((r) => { videre = r; });
    let signal: AbortSignal | undefined;
    const send: Send<K> = async function* (_melding, _kontekst, s): AsyncGenerator<BarHendelse> {
      signal = s;
      yield { type: "tekst", delta: "Første del." };
      await port;
      yield { type: "tekst", delta: " Andre del." };
      yield { type: "ferdig" };
    };
    oppsett({ send });
    await spor();
    await trykk(knapp("Lukk")!);
    expect(signal!.aborted).toBe(false);
    await trykk(felt()!);
    expect(knapp("Stopp")).not.toBeNull();
    await trykk(knapp("Lukk")!);
    await act(async () => { videre(); await new Promise((r) => setTimeout(r, 50)); });
    expect(signal!.aborted).toBe(false);
    await trykk(felt()!);
    expect(traad()!.textContent).toContain("Andre del.");
    expect(traad()!.textContent).not.toContain("Stoppet");
  });
});

describe("AiBar: storreKnapp", () => {
  const forMye = () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
  };
  afterEach(() => vi.restoreAllMocks());

  it("false gives no «Større», also with more than the thread shows, and keeps ✕", async () => {
    forMye();
    oppsett({ storreKnapp: false });
    await spor();
    expect(knapp("Større")).toBeNull();
    expect(traad()!.dataset.stor).toBeUndefined();
    expect(knapp("Lukk")).not.toBeNull();
  });

  it("is true when left out", async () => {
    forMye();
    oppsett();
    await spor();
    expect(knapp("Større")).not.toBeNull();
  });
});

describe("AiBar: what has no ✕", () => {
  it("a page of its own", async () => {
    oppsett({ visning: "side" });
    await spor();
    expect(traad()).not.toBeNull();
    expect(vert.querySelector(".cw-bar-thread-topp")).toBeNull();
  });

  it("the phone's sheet, which has its own in the head", async () => {
    mobilBredde();
    const ref = oppsett();
    act(() => ref.current!.fokuser());
    await spor();
    expect(traad()).not.toBeNull();
    expect(vert.querySelector(".cw-bar-thread-topp")).toBeNull();
  });
});
