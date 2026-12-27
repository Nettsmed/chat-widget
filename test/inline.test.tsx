// @vitest-environment jsdom
// The inline card against its contract: the document is touched only by the app's own functions, and only after the
// user accepts. Stopp, Godta, Forkast, Prøv igjen, the error line, the 8 s undo line and the keyboard.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createRef, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiInline, FRI_HANDLING, type AiInlineHandle, type AiInlineProps, type BarHendelse, type InlineHandling,
  type InlineMarkering, type InlineSend, type InlineUtfall,
} from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type D = { fra: number; til: number };
const GAMMEL = "Vi kan ogås bruke AI her.";
const NY = "Vi kan også bruke AI her.";
const merk = (tekst = GAMMEL): InlineMarkering<D> => ({
  tekst, anker: () => ({ left: 40, top: 200, bottom: 220 }), data: { fra: 1, til: 9 },
});
const HANDLINGER: InlineHandling[] = [
  { id: "bedre", navn: "Skriv bedre" },
  { id: "tone", navn: "Endre tone", under: [{ id: "formell", navn: "Mer formell" }, { id: "kort", navn: "Direkte" }] },
  { id: "forklar", navn: "Forklar", slag: "forklaring" },
];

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
  vert.remove();
  vi.useRealTimers();
});

async function* strom(...h: BarHendelse[]): AsyncGenerator<BarHendelse> {
  yield* h;
}
const svar = (tekst: string): InlineSend<D> => () => strom({ type: "tekst", delta: tekst }, { type: "ferdig" });
/** Some text, then nothing until the signal aborts. */
const henger: InlineSend<D> = async function* (_b, signal) {
  yield { type: "status", tekst: "Leser teksten" };
  yield { type: "tekst", delta: "Vi kan" };
  await new Promise<void>((ok) => signal.addEventListener("abort", () => ok(), { once: true }));
};

function oppsett(send: InlineSend<D> = svar(NY), ekstra: Partial<AiInlineProps<D>> = {}) {
  const angre = vi.fn();
  const godta = vi.fn((): InlineUtfall | Promise<InlineUtfall> => ({ ok: true, angre }));
  const sendSpy = vi.fn(send);
  const onApenEndret = vi.fn();
  const props: AiInlineProps<D> = {
    markering: merk(), handlinger: HANDLINGER, send: sendSpy, godta, onApenEndret, ref, ...ekstra,
  };
  const tegn = (p: Partial<AiInlineProps<D>> = {}) =>
    act(() => rot.render(<StrictMode><AiInline<D> {...props} {...p} /></StrictMode>));
  tegn();
  act(() => void vi.advanceTimersByTime(200));
  return { angre, godta, send: sendSpy, onApenEndret, tegn };
}

const $ = <T extends Element = HTMLElement>(s: string) => vert.querySelector<T>(s);
const kort = () => $(".cw-inline-kort");
const linje = () => $(".cw-inline-linje:not([hidden])");
const fase = () => kort()?.getAttribute("data-fase");
const knapp = (navn: string) => [...vert.querySelectorAll("button")]
  .find((b) => b.getAttribute("aria-label") === navn || b.textContent?.trim().startsWith(navn));
const trykk = (navn: string) => act(async () => {
  const b = knapp(navn);
  if (!b) throw new Error(`no button «${navn}» in ${vert.textContent}`);
  b.click();
});
/** A key where the focus is, like a real press. A button's own Enter is the browser's, so not simulated. */
const tast = async (key: string, valg: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...valg });
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(e);
    await vi.advanceTimersByTimeAsync(0); // lets a stream with several steps run to its end
  });
  return e;
};
function skriv(tekst: string) {
  const felt = document.activeElement as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(felt, tekst);
    felt.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const apneOg = async (handling: string) => { await trykk("Spør AI"); await trykk(handling); };

describe("AiInline: the pill and the list", () => {
  it("shows the pill once the marked text stands still, and nothing without marked text", () => {
    const { tegn } = oppsett(undefined, { markering: null });
    expect($(".cw-inline-pille")).toBeNull();
    tegn({ markering: merk() });
    expect($(".cw-inline-pille")).toBeNull();
    act(() => void vi.advanceTimersByTime(160));
    expect($(".cw-inline-pille")?.textContent).toBe("Spør AI ⌘J");
    tegn({ markering: merk("  ") });
    expect($(".cw-inline-pille")).toBeNull();
  });

  it("places the pill again when bunnOpptatt changes with the same marked text", () => {
    vi.stubGlobal("innerHeight", 768);
    const m: InlineMarkering<D> = { ...merk(), anker: () => ({ left: 40, top: 740, bottom: 760 }) };
    const { tegn } = oppsett(undefined, { markering: m, bunnOpptatt: 0 });
    const topp = () => Number.parseFloat($<HTMLElement>(".cw-inline-pille")?.style.top ?? "NaN");
    const uten = topp();
    tegn({ markering: m, bunnOpptatt: 80 });
    expect(topp()).toBeLessThan(uten);
    tegn({ markering: m, bunnOpptatt: 0 });
    expect(topp()).toBe(uten);
    vi.unstubAllGlobals();
  });

  it("a press on the pill keeps the editor's selection (mousedown and touchend are cancelled)", () => {
    oppsett();
    for (const type of ["mousedown", "touchend"]) {
      const e = new Event(type, { bubbles: true, cancelable: true });
      act(() => { $(".cw-inline-pille")?.dispatchEvent(e); });
      expect(e.defaultPrevented).toBe(true);
    }
    expect(fase()).toBe("liste");
  });

  it("the pill opens the list with the field focused, and starts nothing", async () => {
    const { send, onApenEndret } = oppsett();
    await trykk("Spør AI");
    expect(fase()).toBe("liste");
    expect(document.activeElement).toBe($(".cw-inline-felt"));
    expect([...vert.querySelectorAll("[data-valg]")].map((b) => b.textContent))
      .toEqual(["Skriv bedre", "Endre tone ›", "Forklar"]);
    expect(onApenEndret).toHaveBeenLastCalledWith(true, expect.objectContaining({ fokus: false }));
    expect(send).not.toHaveBeenCalled();
  });

  it("a free instruction goes to send with the marked text and the app's own data", async () => {
    const { send } = oppsett();
    await trykk("Spør AI");
    await tast("Enter");
    expect(send).not.toHaveBeenCalled();
    skriv("  gjør den vennligere ");
    await tast("Enter");
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      handling: FRI_HANDLING, instruks: "gjør den vennligere", markering: { tekst: GAMMEL, data: { fra: 1, til: 9 } },
    });
  });

  it("the second level: Esc steps back with focus on the action, a choice sends its id", async () => {
    const { send } = oppsett();
    await apneOg("Endre tone");
    expect(document.activeElement?.textContent).toContain("Tilbake");
    await tast("Escape");
    expect(fase()).toBe("liste");
    expect(document.activeElement?.textContent).toContain("Endre tone");
    await trykk("Endre tone");
    await trykk("Mer formell");
    expect(send.mock.calls[0]?.[0]).toMatchObject({ handling: "tone", valg: "formell" });
  });

  it("arrow keys walk from the field through the actions and back", async () => {
    oppsett();
    await trykk("Spør AI");
    await tast("ArrowRight");
    expect(document.activeElement).toBe($(".cw-inline-felt"));
    await tast("ArrowDown");
    expect(document.activeElement?.textContent).toBe("Skriv bedre");
    await tast("ArrowRight");
    expect(document.activeElement?.textContent).toContain("Endre tone");
    await tast("ArrowUp");
    await tast("ArrowUp");
    expect(document.activeElement).toBe($(".cw-inline-felt"));
  });

  it("a press outside closes the list and leaves the focus to what was pressed", async () => {
    const { onApenEndret } = oppsett();
    await trykk("Spør AI");
    act(() => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(kort()).toBeNull();
    expect(onApenEndret).toHaveBeenLastCalledWith(false, expect.objectContaining({ fokus: false }));
  });

  it("without the field the first action has the focus and Lukk is there", async () => {
    oppsett(undefined, { friInstruks: false });
    await trykk("Spør AI");
    expect(document.activeElement?.textContent).toBe("Skriv bedre");
    await trykk("Lukk");
    expect(kort()).toBeNull();
  });
});

describe("AiInline: ⌘J", () => {
  it("opens on marked text before anyone else sees the key, and closes again", async () => {
    oppsett();
    const andre = vi.fn();
    document.body.addEventListener("keydown", andre);
    const e = await tast("j", { metaKey: true });
    expect(e.defaultPrevented).toBe(true);
    expect(andre).not.toHaveBeenCalled();
    expect(fase()).toBe("liste");
    await tast("j", { ctrlKey: true });
    expect(kort()).toBeNull();
    document.body.removeEventListener("keydown", andre);
  });

  it("is left alone without marked text, in the bar's field, and with snarveier={false}", async () => {
    const { tegn } = oppsett(undefined, { markering: null });
    expect((await tast("j", { metaKey: true })).defaultPrevented).toBe(false);
    tegn({ markering: merk() });
    const bar = document.createElement("div");
    bar.className = "cw-bar";
    bar.innerHTML = "<textarea></textarea>";
    document.body.append(bar);
    bar.querySelector("textarea")?.focus();
    expect((await tast("j", { metaKey: true })).defaultPrevented).toBe(false);
    bar.remove();
    tegn({ markering: merk(), snarveier: false });
    act(() => void vi.advanceTimersByTime(200));
    expect((await tast("j", { metaKey: true })).defaultPrevented).toBe(false);
    expect($(".cw-inline-pille")?.textContent?.trim()).toBe("Spør AI");
    expect(kort()).toBeNull();
  });
});

describe("AiInline: the stream", () => {
  it("shows status and the text as it comes, with Stopp; Stopp aborts and changes nothing", async () => {
    const { send, godta } = oppsett(henger);
    await apneOg("Skriv bedre");
    expect($(".cw-bar-steps")?.textContent).toBe("Leser teksten");
    expect($(".cw-inline-tekst")?.textContent).toBe("Vi kan");
    expect(knapp("Godta")).toBeUndefined();
    const signal = send.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);
    await trykk("Stopp");
    expect(signal?.aborted).toBe(true);
    expect(fase()).toBe("stoppet");
    expect(kort()?.textContent).toContain("Stoppet");
    expect(godta).not.toHaveBeenCalled();
  });

  it("Esc stops first and closes on the next press; Enter does nothing while it runs", async () => {
    const { godta, onApenEndret } = oppsett(henger);
    await apneOg("Skriv bedre");
    await tast("Enter");
    expect(fase()).toBe("skriver");
    await tast("Escape");
    expect(fase()).toBe("stoppet");
    await tast("Escape");
    expect(kort()).toBeNull();
    expect(onApenEndret).toHaveBeenLastCalledWith(false, expect.objectContaining({ fokus: true }));
    expect(godta).not.toHaveBeenCalled();
  });

  it("nothing from a stopped stream reaches the next one", async () => {
    let slipp = () => {};
    let n = 0;
    const send: InlineSend<D> = async function* () {
      if (n++ > 0) return yield* strom({ type: "tekst", delta: NY }, { type: "ferdig" });
      yield { type: "tekst", delta: "GAMMELT" };
      await new Promise<void>((ok) => { slipp = ok; }); // ignores its signal
      yield { type: "tekst", delta: "SENT" };
      yield { type: "feil", melding: "sent" };
    };
    oppsett(send);
    await apneOg("Skriv bedre");
    await trykk("Stopp");
    await trykk("Prøv igjen");
    await act(async () => slipp());
    expect(fase()).toBe("ferdig");
    expect(kort()?.textContent).not.toContain("SENT");
  });

  it("unmounting and lukk() abort the stream", async () => {
    const { send, tegn } = oppsett(henger);
    await apneOg("Skriv bedre");
    act(() => ref.current?.lukk());
    expect(send.mock.calls[0]?.[1].aborted).toBe(true);
    expect(kort()).toBeNull();
    tegn();
    act(() => { ref.current?.start({ handling: "bedre" }); });
    act(() => rot.render(null));
    expect(send.mock.calls[1]?.[1].aborted).toBe(true);
  });

  it.each<[string, InlineSend<D>, string]>([
    ["a feil event", () => strom({ type: "feil", melding: "Tidsavbrudd." }), "Tidsavbrudd."],
    ["a thrown error, without its message", () => { throw new Error("hemmelig"); }, "Svaret stoppet før"],
    ["a stream without an end", () => strom({ type: "tekst", delta: "Halv" }), "Svaret stoppet før"],
    ["an empty answer", () => strom({ type: "ferdig" }), "Fikk ikke noe svar"],
  ])("%s is one line and Prøv igjen", async (_navn, forste, melding) => {
    let n = 0;
    const { send, godta } = oppsett((b, s) => (n++ === 0 ? forste(b, s) : svar(NY)(b, s)));
    await apneOg("Skriv bedre");
    expect($("[role=alert]")?.textContent).toContain(melding);
    expect(kort()?.textContent).not.toContain("hemmelig");
    expect(knapp("Godta")).toBeUndefined();
    await tast("Enter");
    expect(godta).not.toHaveBeenCalled();
    await trykk("Prøv igjen");
    expect(fase()).toBe("ferdig");
    expect(send.mock.calls[1]?.[0]).toEqual(send.mock.calls[0]?.[0]);
  });

  it("kanProvesIgjen: false hides Prøv igjen", async () => {
    oppsett(() => strom({ type: "feil", melding: "For lang tekst.", kanProvesIgjen: false }));
    await apneOg("Skriv bedre");
    expect(knapp("Prøv igjen")).toBeUndefined();
  });
});

describe("AiInline: a finished suggestion", () => {
  it("shows removed and added words, and has not touched the document", async () => {
    const { godta } = oppsett();
    await apneOg("Skriv bedre");
    expect($("del")?.textContent).toBe("ogås");
    expect($("ins")?.textContent).toBe("også");
    expect(knapp("Godta")?.textContent).toBe("Godta ⏎");
    expect(godta).not.toHaveBeenCalled();
  });

  it("Enter accepts once, a held Enter never does", async () => {
    const { godta } = oppsett();
    await apneOg("Skriv bedre");
    await tast("Enter", { repeat: true });
    expect(godta).not.toHaveBeenCalled();
    await tast("Enter");
    expect(godta).toHaveBeenCalledTimes(1);
    expect(godta).toHaveBeenCalledWith(expect.objectContaining({ tekst: NY }));
    expect(kort()).toBeNull();
  });

  it("Forkast and Esc close without calling godta, and no undo line shows", async () => {
    const { godta } = oppsett();
    await apneOg("Skriv bedre");
    await trykk("Forkast");
    expect(kort()).toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    await apneOg("Skriv bedre");
    await tast("Escape");
    expect(kort()).toBeNull();
    expect(linje()).toBeNull();
    expect(godta).not.toHaveBeenCalled();
  });

  it("Prøv igjen asks for the same again", async () => {
    const { send } = oppsett();
    await apneOg("Skriv bedre");
    await trykk("Prøv igjen");
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]?.[0]).toEqual(send.mock.calls[0]?.[0]);
  });

  it("an explanation is plain text without Godta; Enter closes it", async () => {
    const { godta } = oppsett(svar("Den sier at AI kan brukes her."));
    await apneOg("Forklar");
    expect($(".cw-inline-tekst")?.textContent).toBe("Den sier at AI kan brukes her.");
    expect($("del, ins")).toBeNull();
    expect(knapp("Godta")).toBeUndefined();
    await tast("Enter");
    expect(kort()).toBeNull();
    expect(godta).not.toHaveBeenCalled();
  });

  it("an unchanged text says so and cannot be accepted", async () => {
    const { godta } = oppsett(svar(`${GAMMEL}\n`));
    await apneOg("Skriv bedre");
    expect(kort()?.textContent).toContain("likt teksten");
    expect(knapp("Godta")).toBeUndefined();
    await tast("Enter");
    expect(godta).not.toHaveBeenCalled();
  });

  it("renTekst is for showing only: godta gets the text as it came", async () => {
    const { godta } = oppsett(svar(`**${GAMMEL}**`), { renTekst: (t) => t.replace(/\*\*/g, "") });
    await apneOg("Skriv bedre");
    expect($("del")).toBeNull();
    expect($("ins")?.textContent).toBe(GAMMEL);
    await trykk("Godta");
    expect(godta).toHaveBeenCalledWith(expect.objectContaining({ tekst: `**${GAMMEL}**` }));
  });

  it("a refused or thrown godta keeps the suggestion, without the thrown message", async () => {
    const { godta } = oppsett();
    godta.mockReturnValueOnce({ ok: false, feil: "Teksten er endret." })
      .mockImplementationOnce(() => { throw new Error("hemmelig"); });
    await apneOg("Skriv bedre");
    await trykk("Godta");
    expect($("[role=alert]")?.textContent).toBe("Teksten er endret.");
    await trykk("Godta");
    expect($("[role=alert]")?.textContent).toBe("Kunne ikke gjøre det i teksten.");
    await trykk("Godta");
    expect(godta).toHaveBeenCalledTimes(3);
    expect(kort()).toBeNull();
  });

  it("a slow godta runs once, and Esc waits for it", async () => {
    const { godta } = oppsett();
    let ferdig: (u: InlineUtfall) => void = () => {};
    godta.mockReturnValue(new Promise((ok) => { ferdig = ok; }));
    await apneOg("Skriv bedre");
    await trykk("Godta");
    await trykk("Godta");
    await tast("Enter");
    await tast("Escape");
    expect(godta).toHaveBeenCalledTimes(1);
    expect(fase()).toBe("ferdig");
    await act(async () => ferdig({ ok: true }));
    expect(kort()).toBeNull();
    expect(linje()?.textContent).toBe("Endret i teksten");
  });

  it("nothing marked (a caret): the answer is all added, and the button says Sett inn", async () => {
    oppsett(svar("Ny setning."), { markering: null });
    act(() => { ref.current?.apne(merk("")); });
    expect(kort()?.textContent).toContain("Ved markøren");
    await trykk("Skriv bedre");
    expect($("del")).toBeNull();
    expect($("ins")?.textContent).toBe("Ny setning.");
    expect(knapp("Sett inn")).toBeDefined();
  });
});

describe("AiInline: the undo line", () => {
  it("stands for 8 seconds after Godta", async () => {
    oppsett();
    await apneOg("Skriv bedre");
    await trykk("Godta");
    expect(linje()?.textContent).toContain("Endret i tekstenAngre");
    act(() => void vi.advanceTimersByTime(7900));
    expect(linje()).not.toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    expect(linje()).toBeNull();
  });

  it("Angre calls the app's undo once and says Angret", async () => {
    const { angre } = oppsett();
    await apneOg("Skriv bedre");
    await trykk("Godta");
    await trykk("Angre");
    expect(angre).toHaveBeenCalledTimes(1);
    expect(linje()?.textContent).toBe("Angret");
    act(() => void vi.advanceTimersByTime(2100));
    expect(linje()).toBeNull();
  });

  it("keeps the receipt when the app's own undo changes the document and it calls fjernAngre()", async () => {
    const { angre } = oppsett();
    angre.mockImplementation(() => ref.current?.fjernAngre());
    await apneOg("Skriv bedre");
    await trykk("Godta");
    await trykk("Angre");
    expect(linje()?.textContent).toBe("Angret");
  });

  it("says so when the undo failed", async () => {
    const { angre } = oppsett();
    angre.mockRejectedValue(new Error("hemmelig"));
    await apneOg("Skriv bedre");
    await trykk("Godta");
    await trykk("Angre");
    expect(linje()?.textContent).toBe("Kunne ikke angre.");
  });

  it("shows the app's own reason when it refuses the undo, and only then", async () => {
    const { angre } = oppsett();
    const etter = async (svar: unknown) => {
      angre.mockResolvedValue(svar);
      await apneOg("Skriv bedre");
      await trykk("Godta");
      await trykk("Angre");
      const feil = linje()?.dataset.feil;
      const tekst = linje()?.textContent;
      act(() => void vi.advanceTimersByTime(10_000));
      return [tekst, feil];
    };
    expect(await etter({ ok: false, feil: "Teksten er endret siden." })).toEqual(["Teksten er endret siden.", "true"]);
    expect(await etter({ ok: false, feil: " " })).toEqual(["Kunne ikke angre.", "true"]);
    expect(await etter({ ok: true })).toEqual(["Angret", undefined]);
    expect(await etter(undefined)).toEqual(["Angret", undefined]);
  });

  it("survives an app that closes the card because its own write changed the document", async () => {
    const { godta, onApenEndret } = oppsett();
    godta.mockImplementation(() => {
      ref.current?.lukk();
      return { ok: true, angre: () => {} };
    });
    await apneOg("Skriv bedre");
    await trykk("Godta");
    act(() => ref.current?.lukk());
    expect(kort()).toBeNull();
    expect(linje()?.textContent).toContain("Angre");
    expect(onApenEndret.mock.calls.filter(([apen]) => !apen)).toHaveLength(1);
  });

  it("fjernAngre() while godta is pending cancels the undo, so it cannot overwrite newer typing", async () => {
    const { godta } = oppsett();
    let dok = "old";
    let ferdig = () => {};
    godta.mockImplementation(() => {
      dok = "AI";
      ref.current?.lukk(); // the app's own write, still inside the call: the undo line stands
      ref.current?.fjernAngre();
      return new Promise((ok) => { ferdig = () => ok({ ok: true, angre: () => { dok = "old"; } }); });
    });
    await apneOg("Skriv bedre");
    await trykk("Godta");
    dok += " + newer typing";
    act(() => { ref.current?.lukk(); ref.current?.fjernAngre(); });
    await act(async () => ferdig());
    if (knapp("Angre")) await trykk("Angre");
    expect(dok).toBe("AI + newer typing");
    expect(knapp("Angre")).toBeFalsy();
    expect(linje()?.textContent).toBe("Endret i teksten"); // the write did happen, so the receipt stands
  });

  it.each([
    ["plain", false],
    ["async", true],
  ])("an editor that reports the %s write in a microtask keeps the undo", async (_, vent) => {
    const { godta } = oppsett();
    godta.mockImplementation(() => {
      queueMicrotask(() => { ref.current?.lukk(); ref.current?.fjernAngre(); });
      const svar = { ok: true as const, angre: () => {} };
      return vent ? Promise.resolve(svar) : svar;
    });
    await apneOg("Skriv bedre");
    await trykk("Godta");
    expect(knapp("Angre")).toBeTruthy();
  });

  it("without newer typing a pending godta still gets its undo line, and a refusal is always shown", async () => {
    const { godta } = oppsett();
    let ferdig: (u: InlineUtfall) => void = () => {};
    godta.mockImplementation(() => {
      ref.current?.lukk();
      ref.current?.fjernAngre();
      return new Promise((ok) => { ferdig = ok; });
    });
    await apneOg("Skriv bedre");
    await trykk("Godta");
    await act(async () => ferdig({ ok: true, angre: () => {} }));
    expect(linje()?.textContent).toContain("Angre");
    act(() => ref.current?.fjernAngre());
    act(() => void vi.advanceTimersByTime(200));
    await apneOg("Skriv bedre");
    await trykk("Godta");
    act(() => ref.current?.fjernAngre());
    await act(async () => ferdig({ ok: false, feil: "Ikke lagret." }));
    expect(linje()?.textContent).toBe("Ikke lagret.");
  });

  it("fjernAngre() and a new card take it away", async () => {
    oppsett();
    await apneOg("Skriv bedre");
    await trykk("Godta");
    act(() => ref.current?.fjernAngre());
    expect(linje()).toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    await apneOg("Skriv bedre");
    await trykk("Godta");
    expect(linje()).not.toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    await trykk("Spør AI");
    expect(linje()).toBeNull();
  });
});

describe("AiInline: the app's extra actions and handle", () => {
  it("an extra action runs only on its own press and gets the undo line", async () => {
    const kjor = vi.fn(() => ({ ok: true as const, melding: "Satt inn under", angre: () => {} }));
    const { godta } = oppsett(undefined, { ekstra: [{ id: "under", navn: "Sett inn under", kjor }] });
    await apneOg("Skriv bedre");
    expect(kjor).not.toHaveBeenCalled();
    await trykk("Sett inn under");
    expect(kjor).toHaveBeenCalledWith(expect.objectContaining({ tekst: NY }), "");
    expect(godta).not.toHaveBeenCalled();
    expect(kort()).toBeNull();
    expect(linje()?.textContent).toContain("Satt inn under");
  });

  it("one with a field asks for text, and may ask for a new round on the suggestion", async () => {
    const { send, godta } = oppsett(undefined, {
      ekstra: [{
        id: "be", navn: "Be om endring", felt: { plassholder: "Hva skal endres?" },
        kjor: (_f, instruks) => ({ igjen: { handling: FRI_HANDLING, instruks } }),
      }],
    });
    await apneOg("Skriv bedre");
    await trykk("Be om endring");
    skriv("kortere");
    await tast("Enter");
    expect(godta).not.toHaveBeenCalled();
    expect(send.mock.calls[1]?.[0]).toMatchObject({ handling: FRI_HANDLING, instruks: "kortere", forslag: NY });
    // Still compared with what stands in the document.
    expect($("del")?.textContent).toBe("ogås");
  });

  it("Esc in that field closes only the field", async () => {
    oppsett(undefined, {
      ekstra: [{ id: "be", navn: "Be om endring", felt: { plassholder: "Hva?" }, kjor: () => ({ ok: true }) }],
    });
    await apneOg("Skriv bedre");
    await trykk("Be om endring");
    await tast("Escape");
    expect($(".cw-inline-ekstrafelt")).toBeNull();
    expect(fase()).toBe("ferdig");
    expect(document.activeElement?.textContent).toBe("Be om endring");
  });

  it("explanations get only the extras that ask for them", async () => {
    const kjor = () => ({ ok: true as const });
    oppsett(svar("Forklaring"), { ekstra: [
      { id: "a", navn: "Bare endring", kjor }, { id: "b", navn: "Begge", gjelder: "alle", kjor },
    ] });
    await apneOg("Forklar");
    expect([...vert.querySelectorAll("[data-ekstra]")].map((b) => b.textContent)).toEqual(["Begge"]);
  });

  it("apne and start answer false without marked text; start skips the list", async () => {
    const { send, tegn } = oppsett(undefined, { markering: null, visPille: false });
    expect(ref.current?.apne()).toBe(false);
    expect(ref.current?.start({ handling: "bedre" })).toBe(false);
    tegn({ markering: merk(), visPille: false });
    act(() => void vi.advanceTimersByTime(200));
    expect($(".cw-inline-pille")).toBeNull();
    await act(async () => { ref.current?.start({ handling: "fri", instruks: "kort" }); });
    expect(send.mock.calls[0]?.[0]).toMatchObject({ handling: "fri", instruks: "kort" });
    expect(fase()).toBe("ferdig");
  });

  it("the open card keeps its marked text when the app's selection moves or goes away", async () => {
    const { tegn, godta } = oppsett();
    await trykk("Spør AI");
    tegn({ markering: null });
    await trykk("Skriv bedre");
    await trykk("Godta");
    expect(godta).toHaveBeenCalledWith(expect.objectContaining({ markering: expect.objectContaining({ tekst: GAMMEL }) }));
  });

  it("does not take the focus from another field when the answer comes", async () => {
    let slipp = () => {};
    oppsett(async function* () {
      await new Promise<void>((ok) => { slipp = ok; });
      yield* strom({ type: "tekst", delta: NY }, { type: "ferdig" });
    });
    await apneOg("Skriv bedre");
    const annet = document.createElement("input");
    document.body.append(annet);
    annet.focus();
    await act(async () => slipp());
    expect(fase()).toBe("ferdig");
    expect(document.activeElement).toBe(annet);
    annet.remove();
  });
});

describe("AiInline: edges", () => {
  it("the view follows the card only while the card is in view", async () => {
    let gi: (h: BarHendelse) => void = () => {};
    const rull = vi.fn();
    Element.prototype.scrollIntoView = rull;
    let bunn = 300;
    const rekt = vi.spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(() => new DOMRect(0, bunn - 100, 100, 100));
    oppsett(async function* () {
      for (;;) {
        const h = await new Promise<BarHendelse>((ok) => { gi = ok; });
        yield h;
        if (h.type === "ferdig") return;
      }
    });
    await apneOg("Skriv bedre");
    const send = (h: BarHendelse) => act(async () => { gi(h); await vi.advanceTimersByTimeAsync(0); });
    rull.mockClear();
    await send({ type: "tekst", delta: "Vi " });
    expect(rull).toHaveBeenCalled();
    // The card's own smooth scroll passes places where the card is not in view. That is not the user leaving.
    bunn = -300;
    act(() => { document.dispatchEvent(new Event("scroll")); });
    rull.mockClear();
    await send({ type: "tekst", delta: "kan" });
    expect(rull).toHaveBeenCalled();
    act(() => {
      document.dispatchEvent(new Event("wheel")); // the user scrolls past it
      document.dispatchEvent(new Event("scroll"));
    });
    rull.mockClear();
    await send({ type: "tekst", delta: " bruke" });
    await send({ type: "ferdig" });
    expect(fase()).toBe("ferdig");
    expect(rull).not.toHaveBeenCalled();
    rekt.mockRestore();
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("a card that grows by a level, a field or an error line is brought into view whole", async () => {
    const { godta } = oppsett(undefined, {
      ekstra: [{ id: "be", navn: "Be om endring", felt: { plassholder: "Hva?" }, kjor: () => ({ ok: true }) }],
    });
    godta.mockReturnValue({ ok: false, feil: "Ikke lagret." });
    const rull = vi.fn();
    Element.prototype.scrollIntoView = rull;
    const viste = () => {
      const alle = [...rull.mock.contexts];
      rull.mockClear();
      return alle.includes(kort());
    };
    await tast("j", { metaKey: true });
    viste();
    await trykk("Endre tone ›");
    expect(viste()).toBe(true);
    await trykk("‹ Tilbake");
    await trykk("Skriv bedre");
    viste();
    await trykk("Be om endring");
    expect(viste()).toBe(true);
    await trykk("Godta");
    expect(viste()).toBe(true);
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("an error in the source's cleanup does not take a finished suggestion away", async () => {
    oppsett(async function* () {
      try {
        yield* strom({ type: "tekst", delta: NY }, { type: "ferdig" });
      } finally {
        throw new Error("cleanup"); // eslint-disable-line no-unsafe-finally
      }
    });
    await apneOg("Skriv bedre");
    expect(fase()).toBe("ferdig");
    expect(knapp("Godta")).toBeDefined();
  });

  it("the pill moves when the same words are marked another place", () => {
    const { tegn } = oppsett();
    const topp = () => $(".cw-inline-pille")?.style.top;
    const forst = topp();
    tegn({ markering: { ...merk(), anker: () => ({ left: 40, top: 500, bottom: 520 }) } });
    expect(topp()).not.toBe(forst);
  });

  it("with two editors on the page, ⌘J opens only the one the user is in", async () => {
    const send = svar(NY);
    const en = (id: string) => (
      <div id={id}>
        <textarea />
        <AiInline<D> markering={merk()} handlinger={HANDLINGER} send={send} godta={() => ({ ok: true })} />
      </div>
    );
    act(() => rot.render(<>{en("a")}{en("b")}</>));
    $<HTMLTextAreaElement>("#b textarea")?.focus();
    await tast("j", { metaKey: true });
    expect($("#a .cw-inline-kort")).toBeNull();
    expect($("#b .cw-inline-kort")).not.toBeNull();
  });

  it("with one editor inside another's container, ⌘J goes to the innermost", async () => {
    const kortet = (
      <AiInline<D> markering={merk()} handlinger={HANDLINGER} send={svar(NY)} godta={() => ({ ok: true })} />
    );
    act(() => rot.render(<div id="ytre">{kortet}<div id="indre"><textarea />{kortet}</div></div>));
    $<HTMLTextAreaElement>("#indre textarea")?.focus();
    await tast("j", { metaKey: true });
    expect(vert.querySelectorAll(".cw-inline-kort")).toHaveLength(1);
    expect($("#indre .cw-inline-kort")).not.toBeNull();
  });

  it("the app hears that the card closed also when its godta took the card off the page", async () => {
    const { godta, onApenEndret } = oppsett();
    let ferdig: (u: InlineUtfall) => void = () => {};
    godta.mockReturnValue(new Promise((ok) => { ferdig = ok; }));
    await apneOg("Skriv bedre");
    await trykk("Godta");
    act(() => rot.render(null));
    await act(async () => ferdig({ ok: true }));
    expect(onApenEndret.mock.calls.filter(([apen]) => !apen)).toHaveLength(1);
  });

  it("an extra action that answers after unmount starts no new round", async () => {
    let ferdig: (u: { igjen: { handling: string } }) => void = () => {};
    const { send } = oppsett(undefined, {
      ekstra: [{ id: "x", navn: "Ny runde", kjor: () => new Promise((ok) => { ferdig = ok; }) }],
    });
    await apneOg("Skriv bedre");
    await trykk("Ny runde");
    act(() => rot.render(null));
    await act(async () => ferdig({ igjen: { handling: "bedre" } }));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("an open field runs the app's latest action, and goes away with it", async () => {
    const [gammel, ny] = [vi.fn(() => ({ ok: true as const })), vi.fn(() => ({ ok: true as const }))];
    const be = (kjor: typeof ny) => [{ id: "be", navn: "Be om endring", felt: { plassholder: "Hva?" }, kjor }];
    const { tegn } = oppsett(undefined, { ekstra: be(gammel) });
    await apneOg("Skriv bedre");
    await trykk("Be om endring");
    skriv("kortere");
    tegn({ ekstra: [] });
    expect($(".cw-inline-ekstrafelt")).toBeNull();
    // It does not open again by itself and take the focus.
    tegn({ ekstra: be(gammel) });
    expect($(".cw-inline-ekstrafelt")).toBeNull();
    await trykk("Be om endring");
    skriv("kortere");
    tegn({ ekstra: be(ny) });
    await tast("Enter");
    expect(gammel).not.toHaveBeenCalled();
    expect(ny).toHaveBeenCalledTimes(1);
  });

  it("the answer can be reached with Tab, so a long one can be scrolled and read before Godta", async () => {
    oppsett();
    await apneOg("Skriv bedre");
    expect($<HTMLElement>(".cw-inline-diff")?.tabIndex).toBe(0);
    expect($(".cw-inline-diff")?.getAttribute("aria-label")).toBe("Forslag");
  });

  it("⌘J in the editor waits for a running godta, so a refused write keeps the suggestion", async () => {
    const { godta } = oppsett();
    let ferdig: (u: InlineUtfall) => void = () => {};
    godta.mockReturnValue(new Promise((ok) => { ferdig = ok; }));
    await apneOg("Skriv bedre");
    await trykk("Godta");
    (document.activeElement as HTMLElement).blur();
    expect((await tast("j", { metaKey: true })).defaultPrevented).toBe(true);
    await act(async () => ferdig({ ok: false, feil: "Ikke lagret." }));
    expect(fase()).toBe("ferdig");
    expect($("[role=alert]")?.textContent).toBe("Ikke lagret.");
  });
});

/** A phone, as Safari on iOS behaves: the keyboard shrinks and pans `visualViewport` and leaves `innerHeight`. */
describe("AiInline: on a phone", () => {
  const vv = Object.assign(new EventTarget(), { height: 714, offsetTop: 0, scale: 1 });
  const rull = vi.fn();
  const ekstra = [{ id: "be", navn: "Be om endring", felt: { plassholder: "Hva?" }, kjor: () => ({ ok: true as const }) }];
  /** Everything on the page stands here; the document itself is not scrolled. */
  const staar = (topp: number, hoyde: number) => vi.spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      return this === document.documentElement ? new DOMRect() : new DOMRect(0, topp, 360, hoyde);
    });
  const paaTelefon = async () => {
    const o = oppsett(undefined, { ekstra });
    act(() => void vi.advanceTimersByTime(200));
    await trykk("Spør AI");
    return o;
  };
  beforeEach(() => {
    Object.assign(vv, { height: 714, offsetTop: 0 });
    vi.stubGlobal("innerHeight", 714);
    vi.stubGlobal("visualViewport", vv);
    vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: true }));
    rull.mockClear();
    Element.prototype.scrollIntoView = rull;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("opening the card takes the selection away, and with it the phone's own menu over the card", async () => {
    const fjern = vi.spyOn(Selection.prototype, "removeAllRanges");
    await paaTelefon();
    expect(kort()).not.toBeNull();
    expect(fjern).toHaveBeenCalled();
    fjern.mockRestore();
  });

  it("does not ask the app to focus the editor on close: that opens the keyboard and moves the page", async () => {
    const { onApenEndret } = await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Godta");
    expect(onApenEndret).toHaveBeenLastCalledWith(false, expect.objectContaining({ fokus: false }));
  });

  it("a field the keyboard covers is brought into view", async () => {
    await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Be om endring");
    const rekt = staar(640, 50);
    act(() => { document.dispatchEvent(new Event("pointerdown")); document.dispatchEvent(new Event("scroll")); });
    rull.mockClear();
    vv.height = 404;
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    expect(rull.mock.contexts).toContain($(".cw-inline-ekstrafelt"));
    rekt.mockRestore();
  });

  it("the keyboard for another field, and a pinch, do not pull the page to the card", async () => {
    await paaTelefon();
    await trykk("Skriv bedre");
    act(() => void vi.advanceTimersByTime(300));
    rull.mockClear();
    vv.scale = 1.5;
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    vv.scale = 1;
    const annet = document.body.appendChild(document.createElement("textarea"));
    annet.focus();
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    annet.remove();
    expect(rull).not.toHaveBeenCalled();
  });

  it("a narrow window with a mouse has no such keyboard or menu: focus and selection stay as on desktop", async () => {
    vi.stubGlobal("matchMedia", (q: string) => Object.assign(new EventTarget(), { matches: !q.includes("coarse") }));
    const fjern = vi.spyOn(Selection.prototype, "removeAllRanges");
    const { onApenEndret } = await paaTelefon();
    expect(fjern).not.toHaveBeenCalled();
    fjern.mockRestore();
    await tast("Escape");
    expect(onApenEndret).toHaveBeenLastCalledWith(false, expect.objectContaining({ fokus: true }));
  });

  it("scrolls the card's foot out from under Safari's bar, which scrollIntoView counts as page", async () => {
    const flytt = vi.fn();
    vi.stubGlobal("scrollBy", flytt);
    await paaTelefon();
    const rekt = staar(271, 505);
    await trykk("Skriv bedre");
    expect(flytt).toHaveBeenLastCalledWith({ top: 776 + 12 - 714, behavior: "instant" });
    rekt.mockRestore();
    staar(40, 760); // taller than the screen: its top stays in view
    await trykk("Be om endring");
    expect(flytt).toHaveBeenLastCalledWith({ top: 40 - 12, behavior: "instant" });
  });

  it("in a fixed panel the page behind stays, and in a scroll pane the pane moves", async () => {
    const side = vi.fn();
    const rute = vi.fn();
    vi.stubGlobal("scrollBy", side);
    vert.style.position = "fixed";
    await paaTelefon();
    const rekt = staar(271, 505);
    await trykk("Skriv bedre");
    expect(side).not.toHaveBeenCalled();
    vert.style.overflowY = "auto";
    const maal = { scrollHeight: { value: 900 }, clientHeight: { value: 700 }, scrollBy: { value: rute } };
    vert.getBoundingClientRect = () => new DOMRect(0, 0, 360, 714);
    Object.defineProperties(vert, maal);
    await trykk("Be om endring");
    expect(side).not.toHaveBeenCalled();
    expect(rute).toHaveBeenLastCalledWith({ top: 74, behavior: "instant" });
    rekt.mockRestore();
  });

  it("an answer that comes while the user types in another field does not move the page", async () => {
    let gi: (h: BarHendelse) => void = () => {};
    oppsett(async function* () {
      yield await new Promise<BarHendelse>((ok) => { gi = ok; });
      yield { type: "ferdig" as const };
    });
    act(() => void vi.advanceTimersByTime(200));
    await trykk("Spør AI");
    await trykk("Skriv bedre");
    const annet = document.body.appendChild(document.createElement("textarea"));
    annet.focus();
    rull.mockClear();
    await act(async () => { gi({ type: "tekst", delta: NY }); await vi.advanceTimersByTimeAsync(0); });
    expect(fase()).toBe("ferdig");
    expect(rull).not.toHaveBeenCalled();
    annet.remove();
  });

  it("an answer is still followed when the focus is on something the user does not type in", async () => {
    let gi: (h: BarHendelse) => void = () => {};
    oppsett(async function* () {
      yield await new Promise<BarHendelse>((ok) => { gi = ok; });
      yield { type: "ferdig" as const };
    });
    await trykk("Spør AI");
    await trykk("Skriv bedre");
    const dialog = document.body.appendChild(document.createElement("div"));
    dialog.tabIndex = -1;
    dialog.focus();
    rull.mockClear();
    await act(async () => { gi({ type: "tekst", delta: NY }); await vi.advanceTimersByTimeAsync(0); });
    expect(rull.mock.contexts).toContain(kort());
    dialog.remove();
  });

  it("a field inside a web component counts as a field the user types in", async () => {
    let gi: (h: BarHendelse) => void = () => {};
    oppsett(async function* () {
      yield await new Promise<BarHendelse>((ok) => { gi = ok; });
      yield { type: "ferdig" as const };
    });
    await trykk("Spør AI");
    await trykk("Skriv bedre");
    const vertsel = document.body.appendChild(document.createElement("my-input"));
    const felt = vertsel.attachShadow({ mode: "closed" }).appendChild(document.createElement("input"));
    felt.focus();
    expect(document.activeElement).toBe(vertsel);
    rull.mockClear();
    await act(async () => { gi({ type: "tekst", delta: NY }); await vi.advanceTimersByTimeAsync(0); });
    expect(rull).not.toHaveBeenCalled();
    vertsel.remove();
  });

  it("a button in a web component with an open root is no field", async () => {
    let gi: (h: BarHendelse) => void = () => {};
    oppsett(async function* () {
      yield await new Promise<BarHendelse>((ok) => { gi = ok; });
      yield { type: "ferdig" as const };
    });
    await trykk("Spør AI");
    await trykk("Skriv bedre");
    const vertsel = document.body.appendChild(document.createElement("my-button"));
    vertsel.attachShadow({ mode: "open" }).appendChild(document.createElement("button")).focus();
    expect(document.activeElement).toBe(vertsel);
    rull.mockClear();
    await act(async () => { gi({ type: "tekst", delta: NY }); await vi.advanceTimersByTimeAsync(0); });
    expect(rull.mock.contexts).toContain(kort());
    vertsel.remove();
  });

  it("typing brings the field back: Safari can move the page under it, and «Send» then lies under its bar", async () => {
    await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Be om endring");
    vv.height = 404;
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    const rekt = staar(380, 50);
    const felt = $<HTMLInputElement>(".cw-inline-ekstrafelt input")!;
    const skriv = () => act(() => {
      felt.dispatchEvent(new Event("input", { bubbles: true }));
      vi.advanceTimersByTime(50);
    });
    rull.mockClear();
    skriv();
    expect(rull.mock.contexts).toContain($(".cw-inline-ekstrafelt"));
    rekt.mockRestore();
    const over = staar(-100, 50);
    vv.scale = 2; // a pinch shrinks what shows too, and the user placed it
    rull.mockClear();
    skriv();
    expect(rull).not.toHaveBeenCalled();
    vv.scale = 1;
    vv.height = 714; // no keyboard on the screen: nothing covers it
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    rull.mockClear();
    skriv();
    expect(rull).not.toHaveBeenCalled();
    over.mockRestore();
  });

  /** jsdom has no PointerEvent or TouchEvent with a place. */
  const beroring = (type: string, x: number, y: number) =>
    Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
      pointerType: "touch", clientX: x, clientY: y, changedTouches: [{ clientX: x, clientY: y }],
    });

  it("a page that Safari moves a moment after the typing is brought back too, but not one the user scrolls", async () => {
    await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Be om endring");
    vv.height = 404;
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    const felt = $<HTMLInputElement>(".cw-inline-ekstrafelt input")!;
    const skriv = () => act(() => {
      felt.dispatchEvent(new Event("input", { bubbles: true }));
      vi.advanceTimersByTime(300);
    });
    const flytt = () => act(() => { document.dispatchEvent(new Event("scroll")); vi.advanceTimersByTime(50); });
    skriv();
    const rekt = staar(380, 50);
    rull.mockClear();
    flytt();
    expect(rull.mock.contexts).toContain($(".cw-inline-ekstrafelt"));
    skriv();
    rull.mockClear();
    act(() => { document.dispatchEvent(new Event("touchmove")); });
    flytt();
    expect(rull).not.toHaveBeenCalled();
    skriv();
    act(() => void vi.advanceTimersByTime(2000));
    rull.mockClear();
    flytt(); // long after: nobody typed
    expect(rull).not.toHaveBeenCalled();
    rekt.mockRestore();
  });

  it("scrolling the page with a finger keeps the list and what is typed; a tap outside closes it", async () => {
    await paaTelefon();
    const send = (type: string, x: number, y: number) =>
      act(() => { document.body.dispatchEvent(beroring(type, x, y)); });
    send("pointerdown", 100, 100);
    send("pointercancel", 100, 90); // the browser takes the finger for a scroll
    expect(fase()).toBe("liste");
    send("pointerdown", 100, 100);
    send("pointerup", 100, 160); // moved, on a page with nothing to scroll
    expect(fase()).toBe("liste");
    send("pointerdown", 100, 100);
    send("pointerup", 103, 102);
    expect(kort()).toBeNull();
  });

  it("a finger that slides off the pill does not open the card", () => {
    oppsett(undefined, { ekstra });
    act(() => void vi.advanceTimersByTime(200));
    const pille = $(".cw-inline-pille")!;
    act(() => { pille.dispatchEvent(beroring("touchstart", 100, 100)); });
    act(() => { pille.dispatchEvent(beroring("touchend", 100, 180)); });
    expect(kort()).toBeNull();
    act(() => { pille.dispatchEvent(beroring("touchstart", 100, 100)); });
    act(() => { pille.dispatchEvent(beroring("touchend", 104, 103)); });
    expect(fase()).toBe("liste");
  });

  it("a wide touch screen (a phone on its side, a tablet) is still a touch screen", async () => {
    vi.stubGlobal("matchMedia", (q: string) => Object.assign(new EventTarget(), { matches: q.includes("coarse") }));
    const fjern = vi.spyOn(Selection.prototype, "removeAllRanges");
    const { onApenEndret } = await paaTelefon();
    expect($(".cw-inline")?.dataset.flate).toBe("desktop");
    expect(document.activeElement).toBe(kort());
    expect(fjern).toHaveBeenCalled();
    await tast("Escape");
    expect(onApenEndret).toHaveBeenLastCalledWith(false, expect.objectContaining({ fokus: false }));
  });

  it("a window made lower with a mouse is no keyboard: a card wheeled away stays away", async () => {
    vi.stubGlobal("matchMedia", (q: string) => Object.assign(new EventTarget(), { matches: !q.includes("coarse") }));
    const flytt = vi.fn();
    vi.stubGlobal("scrollBy", flytt);
    await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Be om endring");
    expect(document.activeElement).toBe($(".cw-inline-ekstrafelt input"));
    staar(-900, 300);
    act(() => { document.dispatchEvent(new Event("wheel")); document.dispatchEvent(new Event("scroll")); });
    flytt.mockClear();
    rull.mockClear();
    vv.height = 514;
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    expect(rull).not.toHaveBeenCalled();
    expect(flytt).not.toHaveBeenCalled();
  });

  it("Safari's bar coming back in the user's own scroll does not move the page against the finger", async () => {
    const flytt = vi.fn();
    vi.stubGlobal("scrollBy", flytt);
    await paaTelefon();
    await trykk("Skriv bedre");
    act(() => void vi.advanceTimersByTime(300));
    staar(400, 310);
    const bar = (hoyde: number) => {
      flytt.mockClear();
      rull.mockClear();
      vv.height = hoyde;
      act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    };
    act(() => { document.dispatchEvent(new Event("touchmove")); document.dispatchEvent(new Event("scroll")); });
    bar(658);
    expect(rull).not.toHaveBeenCalled();
    expect(flytt).not.toHaveBeenCalled();
    act(() => { document.dispatchEvent(new Event("pointerdown")); }); // the next flick begins
    bar(640);
    expect(flytt).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1000)); // the scroll is over
    bar(600);
    expect(flytt).toHaveBeenCalledWith({ top: 710 + 12 - 600, behavior: "instant" });
  });

  it("scrolling in the answer, or a little with the keyboard up, does not leave the card's foot covered", async () => {
    const flytt = vi.fn();
    vi.stubGlobal("scrollBy", flytt);
    await paaTelefon();
    await trykk("Skriv bedre");
    act(() => void vi.advanceTimersByTime(300));
    staar(400, 310);
    const bar = (hoyde: number) => {
      flytt.mockClear();
      vv.height = hoyde;
      act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    };
    act(() => {
      kort()!.dispatchEvent(new Event("touchmove", { bubbles: true }));
      $(".cw-inline-kort > *")!.dispatchEvent(new Event("scroll"));
    });
    bar(658);
    expect(flytt).toHaveBeenCalledWith({ top: 710 + 12 - 658, behavior: "instant" });
    vv.height = 404;
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    vi.restoreAllMocks();
    staar(20, 310);
    act(() => { document.dispatchEvent(new Event("touchmove")); document.dispatchEvent(new Event("scroll")); });
    vi.restoreAllMocks();
    staar(400, 310);
    bar(700); // Done on the keyboard, right after
    expect(flytt).toHaveBeenCalledWith({ top: 710 + 12 - 700, behavior: "instant" });
  });

  it("turning the phone is not the keyboard coming up", async () => {
    Object.assign(vv, { width: 402 });
    await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Be om endring");
    const rekt = staar(-200, 50);
    act(() => { document.dispatchEvent(new Event("wheel")); document.dispatchEvent(new Event("scroll")); });
    rull.mockClear();
    for (const [width, height] of [[714, 365], [714, 330]]) { // turned, then Safari's own bar
      Object.assign(vv, { width, height });
      act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    }
    expect(rull).not.toHaveBeenCalled();
    rekt.mockRestore();
  });

  it("the card is put at the text again before it is brought into view, when the window changes", async () => {
    await paaTelefon();
    await trykk("Skriv bedre");
    const rekkefolge: string[] = [];
    rull.mockImplementation(() => { rekkefolge.push("rull"); });
    const bredde = vi.spyOn(kort()!.style, "width", "set").mockImplementation(() => { rekkefolge.push("plass"); });
    vv.height = 700;
    act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    expect(rekkefolge).toEqual(["plass", "rull"]);
    bredde.mockRestore();
    rull.mockReset();
  });

  it("a field the user scrolled away from stays away when the keyboard or the browser's bar goes", async () => {
    await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Be om endring");
    const rekt = staar(-200, 50);
    act(() => { document.dispatchEvent(new Event("wheel")); document.dispatchEvent(new Event("scroll")); });
    rull.mockClear();
    for (const hoyde of [658, 714]) {
      vv.height = hoyde;
      act(() => { vv.dispatchEvent(new Event("resize")); vi.advanceTimersByTime(50); });
    }
    expect(rull).not.toHaveBeenCalled();
    rekt.mockRestore();
  });

  it("the undo line follows what shows when the keyboard pans the page", async () => {
    await paaTelefon();
    await trykk("Skriv bedre");
    await trykk("Godta");
    vv.offsetTop = 82;
    act(() => { vv.dispatchEvent(new Event("scroll")); });
    expect(linje()?.style.marginTop).toBe("82px");
  });
});
