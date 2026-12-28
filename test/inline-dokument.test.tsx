// @vitest-environment jsdom
// An app whose React root is `document` itself (Next hydrates there). React then hears a key only on `document`, side by
// side with the app's own listeners, so the card must stop its keys before they get that far.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiInline, type AiInlineProps, type BarHendelse } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let rot: Root;
const paaDokument = vi.fn();
const lytter = (e: Event) => paaDokument((e as KeyboardEvent).key);
const godta = vi.fn(() => ({ ok: true as const }));
const send = vi.fn(async function* (): AsyncGenerator<BarHendelse> {
  yield { type: "tekst", delta: "Ny tekst." };
  yield { type: "ferdig" };
});
const props: AiInlineProps<null> = {
  markering: { tekst: "Gammel tekst.", anker: () => ({ left: 40, top: 200, bottom: 220 }), data: null },
  handlinger: [{ id: "bedre", navn: "Skriv bedre" }, { id: "tone", navn: "Endre tone", under: [{ id: "k", navn: "Kort" }] }],
  send, godta,
  ekstra: [{ id: "be", navn: "Be om endring", felt: { plassholder: "Hva?" }, kjor: () => ({ ok: true }) }],
};

const $ = (s: string) => document.querySelector<HTMLElement>(s);
const fase = () => $(".cw-inline-kort")?.dataset.fase;
const trykk = (navn: string) => act(async () => {
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(navn))!.click();
  await vi.advanceTimersByTimeAsync(0);
});
const tast = async (key: string, valg: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...valg });
  await act(async () => { document.activeElement!.dispatchEvent(e); await vi.advanceTimersByTimeAsync(0); });
  return e;
};
const skriv = (tekst: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(document.activeElement, tekst);
  document.activeElement!.dispatchEvent(new Event("input", { bubbles: true }));
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  rot = createRoot(document);
  act(() => rot.render(<html><head /><body><AiInline<null> {...props} /></body></html>));
  act(() => void vi.advanceTimersByTime(200));
  document.addEventListener("keydown", lytter);
});
afterEach(() => {
  document.removeEventListener("keydown", lytter);
  act(() => rot.unmount());
  vi.useRealTimers();
});

describe("AiInline in an app rooted on document", () => {
  it("Esc closes the card and nothing behind it", async () => {
    await trykk("Spør AI");
    await tast("Escape");
    expect(fase()).toBeUndefined();
    expect(paaDokument).not.toHaveBeenCalled();
  });

  it("Esc goes one level back at a time: from the second level, and from the extra field", async () => {
    await trykk("Spør AI");
    await trykk("Endre tone");
    await tast("Escape");
    expect(fase()).toBe("liste");
    expect($("[data-valg=tone]")).not.toBeNull();
    await trykk("Skriv bedre");
    await trykk("Be om endring");
    await tast("Escape");
    expect($(".cw-inline-ekstrafelt")).toBeNull();
    expect(fase()).toBe("ferdig");
    await tast("Escape");
    expect(fase()).toBeUndefined();
    expect(paaDokument).not.toHaveBeenCalled();
  });

  it("Enter in the field sends, Enter on the card accepts, arrows move, ⌘J closes: none reach the app", async () => {
    await trykk("Spør AI");
    await tast("ArrowDown");
    expect(document.activeElement).toBe($("[data-valg=bedre]"));
    await tast("ArrowUp");
    skriv("kortere");
    await tast("Enter");
    expect(send).toHaveBeenCalledTimes(1);
    act(() => $(".cw-inline-kort")!.focus());
    await tast("Enter");
    expect(godta).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(200));
    await trykk("Spør AI");
    await tast("j", { metaKey: true });
    expect(fase()).toBeUndefined();
    expect(paaDokument).not.toHaveBeenCalled();
  });

  it("keys of an input method do their own work: not cancelled, not acted on, and not the app's either", async () => {
    await trykk("Spør AI");
    skriv("kortere");
    for (const key of ["Enter", "Escape"]) {
      expect((await tast(key, { isComposing: true })).defaultPrevented).toBe(false);
    }
    expect(send).not.toHaveBeenCalled();
    expect(fase()).toBe("liste");
    expect(paaDokument).not.toHaveBeenCalled();
  });

  it("Enter on a button is left to the browser, and keys the card does not own go on to the app", async () => {
    await trykk("Spør AI");
    act(() => $("[data-valg=bedre]")!.focus());
    expect((await tast("Enter")).defaultPrevented).toBe(false);
    expect(paaDokument).not.toHaveBeenCalled();
    await tast("k", { metaKey: true });
    expect(paaDokument.mock.calls).toEqual([["k"]]);
  });
});
