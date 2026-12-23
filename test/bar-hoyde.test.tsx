// @vitest-environment jsdom
// The row over the bar's thread: more or less of the conversation, and the way to a page of its own.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, type AiBarProps, type BarHendelse, type Send, type TolkKommando } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let rot: Root;
let vert: HTMLDivElement;
let hoyde = { innhold: 0, vises: 0 };
let mobil = false;

const tolk: TolkKommando<null> = (tekst) => (tekst.trim() ? { slag: "ai", tekst: tekst.trim() } : { slag: "tom" });
const svar: Send<null> = async function* (): AsyncGenerator<BarHendelse> {
  yield { type: "tekst", delta: "Hei" };
  yield { type: "ferdig" };
};
const vis = async (o: Partial<AiBarProps<null>> = {}) => act(async () => {
  rot.render(<AiBar tolkKommando={tolk} send={svar} kontekst={null} {...o} />);
});
const knapp = (navn: string) => [...vert.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === navn);
const traad = () => vert.querySelector<HTMLElement>(".cw-bar-thread");
async function spor() {
  const felt = vert.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(felt, "hva haster?");
    felt.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { felt.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
}

beforeEach(() => {
  mobil = false;
  hoyde = { innhold: 0, vises: 0 };
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("max-width") && mobil, media, addEventListener: () => {}, removeEventListener: () => {},
  }));
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(() => hoyde.innhold);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => hoyde.vises);
  vert = document.body.appendChild(document.createElement("div"));
  rot = createRoot(vert);
});
afterEach(() => {
  act(() => rot.unmount());
  vert.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the thread's height", () => {
  it("can be made larger only when there is more than it shows, and back again", async () => {
    await vis();
    await spor();
    expect(knapp("Større")).toBeUndefined();
    hoyde = { innhold: 900, vises: 300 };
    await spor();
    expect(traad()!.dataset.stor).toBeUndefined();
    await act(async () => { knapp("Større")!.click(); });
    expect(traad()!.dataset.stor).toBe("true");
    // Large shows all of it: the way back is still there.
    hoyde = { innhold: 500, vises: 500 };
    await spor();
    await act(async () => { knapp("Mindre")!.click(); });
    expect(traad()!.dataset.stor).toBeUndefined();
    expect(knapp("Mindre")).toBeUndefined();
  });

  it("the phone's sheet has its own height, and neither button", async () => {
    mobil = true;
    hoyde = { innhold: 900, vises: 300 };
    await vis({ onEgenSide: () => {} });
    await act(async () => { vert.querySelector<HTMLElement>(".cw-bar-pill")!.click(); });
    await spor();
    expect(traad()).not.toBeNull();
    expect(knapp("Større")).toBeUndefined();
    expect(knapp("Åpne på egen side")).toBeUndefined();
  });
});

describe("a page of its own", () => {
  it("is offered only when the app has one, with the app's text", async () => {
    await vis();
    await spor();
    expect(knapp("Åpne på egen side")).toBeUndefined();
    const onEgenSide = vi.fn();
    await vis({ onEgenSide, tekster: { egenSide: "Open as a page" } });
    await act(async () => { knapp("Open as a page")!.click(); });
    expect(onEgenSide).toHaveBeenCalledTimes(1);
  });
});
