// @vitest-environment jsdom
// AR-1252, the inline card: a card that stays out of the bar's sheet, a held key after the card closes, an old undo
// beside a newer change, and Esc one step at a time in «Be om endring».
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiBar, AiInline, type AiInlineHandle, type AiInlineProps, type BarHendelse, type InlineMarkering, type InlineSend,
  type InlineUtfall,
} from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type D = { fra: number };
const GAMMEL = "Vi kan ogås bruke AI her.";
const NY = "Vi kan også bruke AI her.";
const merk = (): InlineMarkering<D> => ({
  tekst: GAMMEL, anker: () => ({ left: 40, top: 200, bottom: 220 }), data: { fra: 1 },
});

let rot: Root;
let vert: HTMLDivElement;
let ref: React.RefObject<AiInlineHandle<D> | null>;

beforeEach(() => {
  vi.useFakeTimers();
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
  ref = createRef();
});

afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  document.documentElement.removeAttribute("data-cw-bar-las");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function* strom(...h: BarHendelse[]): AsyncGenerator<BarHendelse> {
  yield* h;
}
const svar: InlineSend<D> = () => strom({ type: "tekst", delta: NY }, { type: "ferdig" });

/** An answer that waits at the gate until `slipp()`. */
function port() {
  let apen: () => void = () => {};
  const grind = new Promise<void>((ok) => { apen = ok; });
  const send: InlineSend<D> = async function* () {
    yield { type: "tekst", delta: "Vi kan" };
    await grind;
    yield { type: "tekst", delta: " også bruke AI her." };
    yield { type: "ferdig" };
  };
  return { send, slipp: () => act(async () => { apen(); await vi.advanceTimersByTimeAsync(0); }) };
}

type Ekstra = Partial<AiInlineProps<D>>;
function tegn(send: InlineSend<D> = svar, ekstra: Ekstra = {}, bar = false) {
  const angre = vi.fn();
  const godta = vi.fn((): InlineUtfall | Promise<InlineUtfall> => ({ ok: true, angre }));
  const props: AiInlineProps<D> = {
    markering: merk(), handlinger: [{ id: "bedre", navn: "Skriv bedre" }], send: vi.fn(send), godta, ref, ...ekstra,
  };
  act(() => rot.render(
    <>
      {bar ? <AiBar tolkKommando={() => ({ slag: "tom" })} send={() => strom()} kontekst={null} /> : null}
      <AiInline<D> {...props} />
    </>,
  ));
  act(() => void vi.advanceTimersByTime(200));
  return { godta, angre };
}

const $ = <T extends Element = HTMLElement>(s: string) => vert.querySelector<T>(s);
const kort = () => $(".cw-inline-kort");
const trykk = (navn: string) => act(async () => {
  const b = [...vert.querySelectorAll("button")].find((x) => x.textContent?.trim().startsWith(navn));
  if (!b) throw new Error(`no button «${navn}»`);
  b.click();
});
const tast = async (key: string, valg: KeyboardEventInit = {}, mal?: Element) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...valg });
  await act(async () => {
    (mal ?? document.activeElement ?? document.body).dispatchEvent(e);
    await vi.advanceTimersByTimeAsync(0);
  });
  return e;
};
const apneOgStart = async () => {
  act(() => { ref.current!.apne(); });
  await act(async () => { ref.current!.start({ handling: "bedre" }); await vi.advanceTimersByTimeAsync(0); });
};

describe("a card and the bar's sheet", () => {
  function medArk() {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: !q.includes("reduced-motion"), media: q, addEventListener: () => {}, removeEventListener: () => {},
    }));
  }

  it("an answer that finishes behind an open sheet takes neither the focus nor the page's scroll", async () => {
    medArk();
    const rull = vi.fn();
    Element.prototype.scrollIntoView = rull;
    const g = port();
    tegn(g.send, {}, true);
    await apneOgStart();
    await act(async () => $<HTMLButtonElement>(".cw-bar-pill")!.click());
    expect($(".cw-bar-sheet")).not.toBeNull();
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    rull.mockClear();
    await g.slipp();
    expect($(".cw-inline-kort")?.getAttribute("data-fase")).toBe("ferdig");
    expect(kort()?.contains(document.activeElement)).toBe(false);
    expect(rull).not.toHaveBeenCalled();
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("a card opened in the handler that closes the sheet gets its focus and its scroll", async () => {
    medArk();
    const rull = vi.fn();
    Element.prototype.scrollIntoView = rull;
    tegn(svar, {}, true);
    await act(async () => $<HTMLButtonElement>(".cw-bar-pill")!.click());
    expect($(".cw-bar-sheet")).not.toBeNull();
    expect(document.querySelector("[data-cw-bar-las]")).not.toBeNull();
    (document.activeElement as HTMLElement | null)?.blur();
    rull.mockClear();
    await act(async () => {
      $<HTMLButtonElement>(".cw-bar-sheet-head .cw-bar-icon[aria-label]:last-of-type")!.click();
      ref.current!.apne();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect($(".cw-bar-sheet")).toBeNull();
    expect(document.querySelector("[data-cw-bar-las]")).toBeNull();
    expect(kort()).not.toBeNull();
    expect(kort()?.contains(document.activeElement)).toBe(true);
    expect(rull).toHaveBeenCalled();
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("⌘J does not open the card while a sheet is open, and does when none is", async () => {
    medArk();
    tegn(svar, {}, true);
    await act(async () => $<HTMLButtonElement>(".cw-bar-pill")!.click());
    (document.activeElement as HTMLElement | null)?.blur();
    await tast("j", { metaKey: true }, document.body);
    expect(kort()).toBeNull();
    act(() => { document.querySelector<HTMLButtonElement>(".cw-bar-sheet-head button")?.click(); });
    act(() => { document.documentElement.removeAttribute("data-cw-bar-las"); });
    await tast("j", { metaKey: true }, document.body);
    expect(kort()).not.toBeNull();
  });
});

describe("a key held down after the card closes", () => {
  it("never reaches the app, and the next press does", async () => {
    tegn();
    const app = vi.fn();
    document.addEventListener("keydown", app);
    await apneOgStart();
    expect(kort()?.getAttribute("data-fase")).toBe("ferdig");
    kort()!.focus();
    await tast("Enter");
    expect(kort()).toBeNull();
    app.mockClear();
    await tast("Enter", { repeat: true }, document.body);
    await tast("Enter", { repeat: true }, document.body);
    expect(app).not.toHaveBeenCalled();
    await act(async () => { document.body.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true })); });
    await tast("Enter", {}, document.body);
    expect(app).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", app);
  });

  it("holds for Esc too, and another key is not held", async () => {
    tegn();
    const app = vi.fn();
    document.addEventListener("keydown", app);
    await apneOgStart();
    kort()!.focus();
    await tast("Escape");
    expect(kort()).toBeNull();
    app.mockClear();
    await tast("Escape", { repeat: true }, document.body);
    expect(app).not.toHaveBeenCalled();
    await tast("a", { repeat: true }, document.body);
    expect(app).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", app);
  });
});

describe("an old undo", () => {
  it("that finishes late does not unprotect the line of a newer change that is being undone", async () => {
    const slipp: (() => void)[] = [];
    const angre = () => new Promise<undefined>((ok) => { slipp.push(() => ok(undefined)); });
    const godta = vi.fn((): InlineUtfall => ({ ok: true, angre }));
    tegn(svar, { godta });
    for (let i = 0; i < 2; i++) {
      await apneOgStart();
      await trykk("Godta");
      await trykk("Angre");
      expect($(".cw-inline-linje:not([hidden])")).not.toBeNull();
    }
    expect(slipp).toHaveLength(2);
    await act(async () => { slipp[0]!(); await vi.advanceTimersByTimeAsync(0); });
    act(() => { ref.current!.fjernAngre(); });
    expect($(".cw-inline-linje:not([hidden])")).not.toBeNull();
    await act(async () => { slipp[1]!(); await vi.advanceTimersByTimeAsync(0); });
    expect($(".cw-inline-linje:not([hidden])")?.textContent).toContain("Angret");
  });
});

describe("«Be om endring»", () => {
  const ekstra = [{ id: "be", navn: "Be om endring", felt: { plassholder: "Hva?" }, kjor: () => ({ ok: true as const }) }];

  it("Esc on Send goes back one step and the card stays", async () => {
    tegn(svar, { ekstra });
    await apneOgStart();
    await trykk("Be om endring");
    expect($(".cw-inline-ekstrafelt")).not.toBeNull();
    const felt = $<HTMLInputElement>(".cw-inline-ekstrafelt input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(felt, "kortere");
      felt.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const send = [...vert.querySelectorAll<HTMLButtonElement>(".cw-inline-ekstrafelt button")].find(
      (b) => b.textContent === "Send")!;
    act(() => send.focus());
    expect(document.activeElement).toBe(send);
    const e = await tast("Escape");
    expect(e.defaultPrevented).toBe(true);
    expect($(".cw-inline-ekstrafelt")).toBeNull();
    expect(kort()?.getAttribute("data-fase")).toBe("ferdig");
  });

  it("Esc in the field still goes back one step, and Esc once more closes the card", async () => {
    tegn(svar, { ekstra });
    await apneOgStart();
    await trykk("Be om endring");
    await tast("Escape");
    expect($(".cw-inline-ekstrafelt")).toBeNull();
    expect(kort()).not.toBeNull();
    await tast("Escape", {}, kort()!);
    expect(kort()).toBeNull();
  });
});
