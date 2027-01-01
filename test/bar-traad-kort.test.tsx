// @vitest-environment jsdom
// `traadKort`: the thread as a card over the page (docs/bar-contract.md § Looks an app chooses).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, lagSamtaleLager, type AiBarProps, type BarHendelse, type Send, type TolkKommando } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let rot: Root;
let vert: HTMLDivElement;
let mobil = false;
let slutt: () => void;
let avbrutt = false;

const tolk: TolkKommando<null> = (tekst) => (tekst.trim() ? { slag: "ai", tekst: tekst.trim() } : { slag: "tom" });
const svar: Send<null> = async function* (_m, _k, signal): AsyncGenerator<BarHendelse> {
  signal.addEventListener("abort", () => { avbrutt = true; });
  yield { type: "tekst", delta: "Hei" };
  await new Promise<void>((f) => { slutt = f; });
  yield { type: "ferdig" };
};
const vis = async (o: Partial<AiBarProps<null>> = {}) => act(async () => {
  rot.render(<AiBar tolkKommando={tolk} send={svar} kontekst={null} {...o} />);
});
const finn = (v: string) => vert.querySelector<HTMLElement>(v);
const skjul = () => [...vert.querySelectorAll("button")].find((b) => b.textContent === "Skjul, la den jobbe");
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
  avbrutt = false;
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("max-width") && mobil, media, addEventListener: () => {}, removeEventListener: () => {},
  }));
  vert = document.body.appendChild(document.createElement("div"));
  rot = createRoot(vert);
});
afterEach(() => {
  act(() => rot.unmount());
  vert.remove();
  vi.unstubAllGlobals();
});

describe("traadKort", () => {
  const kort = { hode: <b id="hode" />, verktoy: <i id="verktoy" />, skjult: <u id="skjult" /> };

  it("puts «Skjul» in the row over the thread, and hiding shows the app's way back without stopping the answer", async () => {
    await vis({ samtaler: lagSamtaleLager(), traadKort: kort });
    expect(finn("#skjult")).toBeNull();
    await spor();
    expect(finn(".cw-bar-flyt .cw-bar-thread-topp #hode")).not.toBeNull();
    expect(finn(".cw-bar-flyt .cw-bar-thread-topp #verktoy")).not.toBeNull();
    expect(finn(".cw-bar-bg")).toBeNull();
    expect(skjul()!.closest(".cw-bar-thread-topp")).not.toBeNull();
    await act(async () => { skjul()!.click(); });
    expect(finn(".cw-bar-thread")).toBeNull();
    expect(finn(".cw-bar-flyt #skjult")).not.toBeNull();
    expect(finn(".cw-bar-statuspill")).toBeNull();
    expect(avbrutt).toBe(false);
    await act(async () => { slutt(); });
    // The app's card says that the answer is ready: no toast over it as well.
    expect(finn(".cw-bar-varsel-boks")).toBeNull();
  });

  it("without the app's own hidden card the toast tells that the answer is ready", async () => {
    await vis({ samtaler: lagSamtaleLager(), traadKort: { hode: kort.hode } });
    await spor();
    await act(async () => { skjul()!.click(); });
    await act(async () => { slutt(); });
    expect(finn(".cw-bar-varsel-boks")).not.toBeNull();
  });

  it("keeps the status pills of other conversations above the card, never between it and the field", async () => {
    const samtaler = lagSamtaleLager();
    await vis({ samtaler, traadKort: kort });
    await spor();
    await act(async () => { samtaler.ny(); });
    await spor();
    const lag = [...finn(".cw-bar-flyt")!.children].map((e) => e.className);
    expect(lag.findIndex((c) => c.includes("cw-bar-statuspiller"))).toBeGreaterThanOrEqual(0);
    expect(lag.at(-1)).toContain("cw-bar-thread-wrap");
  });

  it("takes the app's air, width and surface for a bar that has a frame of its own", async () => {
    await vis({ samtaler: lagSamtaleLager(), traadKort: { luft: 8, innrykk: -1, flate: "white" } });
    await spor();
    const lag = finn(".cw-bar-flyt")!;
    expect([lag.style.bottom, lag.style.left, lag.style.right]).toEqual(["calc(100% + 8px)", "-1px", "-1px"]);
    expect(lag.querySelector<HTMLElement>(".cw-bar-thread-wrap")!.style.background).toBe("white");
    await act(async () => { slutt(); });
  });

  it("has no «Skjul» when nothing runs", async () => {
    await vis({ samtaler: lagSamtaleLager(), traadKort: kort });
    await spor();
    await act(async () => { slutt(); });
    expect(finn(".cw-bar-thread")).not.toBeNull();
    expect(skjul()).toBeUndefined();
  });

  it("is off without the option, as a page and on a phone", async () => {
    await vis({ samtaler: lagSamtaleLager() });
    await spor();
    expect(finn(".cw-bar-flyt")).toBeNull();
    expect(skjul()!.closest(".cw-bar-bg")).not.toBeNull();
    await vis({ traadKort: kort, visning: "side" });
    expect(finn(".cw-bar-flyt")).toBeNull();
    act(() => rot.unmount());
    mobil = true;
    rot = createRoot(vert);
    await vis({ traadKort: kort });
    expect(finn(".cw-bar-flyt")).toBeNull();
  });
});
