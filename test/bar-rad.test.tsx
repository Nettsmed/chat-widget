// @vitest-environment jsdom
// AR-1252, the bar: what a screen reader hears, «Prøv igjen» on an older turn, a controlled thread that hands back an
// older copy, two sheets at once, an error left in the hint line, and the paths no test covered before.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiBar, type AiBarHandle, type AiBarProps, type BarHendelse, type BarTraad, type KontekstElement, type Send,
  type TolkKommando,
} from "../bar";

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
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function telefon() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: !query.includes("reduced-motion"), media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
}

const kjorMock = vi.fn(async () => ({ ok: true as const, melding: "Kjørt" }));
const tolk: TolkKommando<K> = (tekst) => {
  const t = tekst.trim();
  if (!t) return { slag: "tom" };
  if (t.startsWith("w")) return { slag: "grep", beskrivelse: "Venter på", kjor: kjorMock };
  return { slag: "ai", tekst: t };
};

function tegn(send: Send<K>, ekstra: Partial<AiBarProps<K>> = {}, dit: Root = rot) {
  const sendSpy = vi.fn(send);
  act(() => dit.render(<AiBar tolkKommando={tolk} send={sendSpy} kontekst={KONTEKST} {...ekstra} />));
  return sendSpy;
}

const en = <T extends Element = HTMLElement>(css: string) => vert.querySelector<T>(css);
const felt = () => en<HTMLTextAreaElement>("textarea")!;
const knapp = (navn: string) =>
  [...vert.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === navn || b.textContent === navn);

function skriv(tekst: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), tekst);
    felt().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const enter = () => act(async () => {
  felt().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
});

async function spor(tekst: string) {
  skriv(tekst);
  await enter();
}

async function* strom(...hendelser: BarHendelse[]): AsyncGenerator<BarHendelse> {
  yield* hendelser;
}

/** An answer in chunks that the test ends itself: `slipp(h)` gives the next event. */
function styrt() {
  const ko: BarHendelse[] = [];
  let vekk: (() => void) | null = null;
  const send: Send<K> = async function* () {
    for (;;) {
      while (ko.length === 0) await new Promise<void>((ok) => { vekk = ok; });
      const h = ko.shift()!;
      yield h;
      if (h.type === "ferdig" || h.type === "feil") return;
    }
  };
  const slipp = async (...h: BarHendelse[]) => {
    ko.push(...h);
    await act(async () => { vekk?.(); });
  };
  return { send, slipp };
}

const region = () => en('[role="status"]');
const traadMelding = () => region()?.querySelector("[data-traad]") ?? null;

describe("a screen reader: a status while the answer runs, the finished answer once", () => {
  it("the thread itself is not a live region", async () => {
    tegn(() => strom({ type: "tekst", delta: "Hei" }, { type: "ferdig" }));
    await spor("hva haster?");
    const traad = en(".cw-bar-thread")!;
    expect(traad.getAttribute("aria-live")).not.toBe("polite");
    expect(traad.querySelector('[aria-live="polite"], [role="status"], [role="alert"]')).toBeNull();
  });

  it("the region is there before any text, keeps its node, and says the status and then the answer", async () => {
    const s = styrt();
    tegn(s.send);
    const foer = region();
    expect(foer).not.toBeNull();
    expect(foer!.textContent).toBe("");
    await spor("hva haster?");
    expect(region()).toBe(foer);
    expect(region()!.textContent).toBe("Tenker …");
    await s.slipp({ type: "status", tekst: "Leser oppgaven …" });
    expect(region()!.textContent).toBe("Leser oppgaven …");
    await s.slipp({ type: "tekst", delta: "Halvt " });
    await s.slipp({ type: "tekst", delta: "svar" });
    expect(region()!.textContent).toBe("Leser oppgaven …");
    await s.slipp({ type: "ferdig" });
    expect(region()!.textContent).toBe("Halvt svar");
    expect(region()).toBe(foer);
  });

  it("two identical questions in a row are both announced: the message is a new node each time", async () => {
    tegn(() => strom({ type: "status", tekst: "Leser" }, { type: "tekst", delta: "Samme" }, { type: "ferdig" }));
    await spor("samme?");
    const forste = traadMelding();
    expect(region()!.textContent).toBe("Samme");
    await spor("samme?");
    expect(en(".cw-bar-svar")).not.toBeNull();
    expect(traadMelding()).not.toBe(forste);
    expect(region()!.textContent).toBe("Samme");
  });

  it("the second identical question's status is announced too: a new node with the same text", async () => {
    const s = styrt();
    tegn(s.send);
    await spor("samme?");
    await s.slipp({ type: "status", tekst: "Leser" });
    const forste = traadMelding();
    expect(forste?.textContent).toBe("Leser");
    await s.slipp({ type: "ferdig" });
    await spor("samme?");
    await s.slipp({ type: "status", tekst: "Leser" });
    expect(traadMelding()?.textContent).toBe("Leser");
    expect(traadMelding()).not.toBe(forste);
    expect(forste?.isConnected).toBe(false);
  });
});

describe("«Prøv igjen»", () => {
  const feil: BarHendelse = { type: "feil", melding: "Fikk ikke svar." };

  it("on an older failed turn asks again at the end, with the whole history", async () => {
    let n = 0;
    const send = tegn(() => {
      n += 1;
      if (n === 1) return strom(feil);
      if (n === 2) return strom({ type: "tekst", delta: "B-svar" }, { type: "ferdig", id: "s2" });
      return strom({ type: "tekst", delta: "A-svar" }, { type: "ferdig", id: "s3" });
    });
    await spor("a");
    await spor("b");
    expect(vert.querySelectorAll(".cw-bar-turn")).toHaveLength(2);
    const forste = vert.querySelector(".cw-bar-turn")!;
    await act(async () => [...forste.querySelectorAll("button")].find((b) => b.textContent === "Prøv igjen")!.click());
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[2]?.[0]).toEqual({
      tekst: "a",
      historikk: [{ rolle: "bruker", tekst: "b" }, { rolle: "assistent", tekst: "B-svar", id: "s2" }],
    });
    const turer = [...vert.querySelectorAll(".cw-bar-turn")];
    expect(turer).toHaveLength(3);
    expect(turer[0]?.querySelector(".cw-bar-error")).not.toBeNull();
    expect(turer[2]?.querySelector(".cw-bar-svar")?.textContent).toContain("A-svar");
  });

  it("on the last turn answers in place, with the turns before it as history", async () => {
    let n = 0;
    const send = tegn(() => {
      n += 1;
      if (n === 1) return strom({ type: "tekst", delta: "A" }, { type: "ferdig", id: "s1" });
      return n === 2 ? strom(feil) : strom({ type: "tekst", delta: "B" }, { type: "ferdig" });
    });
    await spor("a");
    await spor("b");
    await act(async () => knapp("Prøv igjen")!.click());
    expect(send.mock.calls[2]?.[0]).toEqual({
      tekst: "b", historikk: [{ rolle: "bruker", tekst: "a" }, { rolle: "assistent", tekst: "A", id: "s1" }],
    });
    expect(vert.querySelectorAll(".cw-bar-turn")).toHaveLength(2);
  });
});

describe("a controlled thread", () => {
  it("a finished turn stays finished when the app hands back an older copy after the stream ended", async () => {
    let lagret: BarTraad = { turer: [] };
    const onTraadEndret = vi.fn((t: BarTraad) => { lagret = t; });
    const send = tegn(() => strom({ type: "tekst", delta: "Hei" }, { type: "ferdig", id: "s1" }), {
      traad: lagret, onTraadEndret,
    });
    await spor("hva haster?");
    expect(lagret.turer[0]?.tilstand).toBe("ferdig");
    const eldre: BarTraad = { turer: [{ ...lagret.turer[0]!, tilstand: "strommer", tekst: "He" }] };
    delete (eldre.turer[0] as { svarId?: string }).svarId;
    act(() => rot.render(
      <AiBar tolkKommando={tolk} send={send} kontekst={KONTEKST} traad={eldre} onTraadEndret={onTraadEndret} />,
    ));
    expect(en(".cw-bar-stopped")).toBeNull();
    expect(en(".cw-bar-svar")?.textContent).toContain("Hei");
    expect(onTraadEndret.mock.calls.every(([t]) => t.turer[0]?.tilstand !== "stoppet")).toBe(true);
    expect(lagret.turer[0]?.tilstand).toBe("ferdig");
  });
});

describe("the page lock of two sheets", () => {
  it("closing one sheet leaves the lock the other still needs", async () => {
    telefon();
    const a = document.createElement("div");
    const b = document.createElement("div");
    document.body.append(a, b);
    const [ra, rb] = [createRoot(a), createRoot(b)];
    const refA = { current: null as AiBarHandle | null };
    const refB = { current: null as AiBarHandle | null };
    act(() => {
      ra.render(<AiBar tolkKommando={tolk} send={() => strom()} kontekst={KONTEKST} ref={refA} />);
      rb.render(<AiBar tolkKommando={tolk} send={() => strom()} kontekst={KONTEKST} ref={refB} />);
    });
    act(() => { refA.current!.apne(); refB.current!.apne(); });
    expect(document.querySelectorAll(".cw-bar-sheet")).toHaveLength(2);
    expect(document.querySelectorAll("[data-cw-bar-las]")).toHaveLength(1);
    act(() => refA.current!.lukk());
    expect(document.querySelectorAll(".cw-bar-sheet")).toHaveLength(1);
    expect(document.querySelectorAll("[data-cw-bar-las]")).toHaveLength(1);
    act(() => refB.current!.lukk());
    expect(document.querySelectorAll("[data-cw-bar-las]")).toHaveLength(0);
    act(() => { ra.unmount(); rb.unmount(); });
  });
});

describe("the hint line when the chips change", () => {
  const A: KontekstElement = { id: "a", label: "Rad A" };
  const B: KontekstElement = { id: "b", label: "Rad B" };

  it("an error from a command is cleared when the chips change afterwards, a receipt is not", async () => {
    const svar = (): Send<K> => () => strom();
    tegn(svar(), { kontekstListe: [A], onFjernKontekst: () => {} });
    kjorMock.mockResolvedValueOnce({ ok: false, feil: "Fant ikke raden." } as never);
    skriv("w fre");
    await enter();
    expect(en(".cw-bar-hint")?.textContent).toContain("Fant ikke raden.");
    tegn(svar(), { kontekstListe: [A, B], onFjernKontekst: () => {} });
    expect(en(".cw-bar-hint")?.textContent).not.toContain("Fant ikke raden.");
    kjorMock.mockResolvedValueOnce({ ok: true, melding: "Satt på vent" } as never);
    await enter();
    expect(en(".cw-bar-hint")?.textContent).toContain("Satt på vent");
    tegn(svar(), { kontekstListe: [B], onFjernKontekst: () => {} });
    expect(en(".cw-bar-hint")?.textContent).toContain("Satt på vent");
  });
});

describe("a kept draft and the focus after a chip goes", () => {
  it("the caret stands after the draft: typing «X» gives «mitt utkastX», not «Xmitt utkast»", async () => {
    telefon();
    const A: KontekstElement = { id: "a", label: "Rad A" };
    const ref = { current: null as AiBarHandle | null };
    let liste = [A];
    const tegnListe = () => act(() => rot.render(
      <AiBar tolkKommando={tolk} send={() => strom()} kontekst={KONTEKST} kontekstListe={liste} ref={ref}
        onFjernKontekst={(id) => { liste = liste.filter((k) => k.id !== id); tegnListe(); }} />));
    tegnListe();
    await act(async () => en(".cw-bar-pill")!.click());
    skriv("mitt utkast");
    act(() => ref.current!.lukk());
    act(() => ref.current!.apne());
    expect(felt().value).toBe("mitt utkast");
    const fjern = [...vert.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.getAttribute("aria-label") === "Fjern Rad A")!;
    act(() => fjern.focus());
    await act(async () => fjern.click());
    expect(document.activeElement).toBe(felt());
    expect([felt().selectionStart, felt().selectionEnd]).toEqual([11, 11]);
  });
});

describe("a command that changes the chips and then fails", () => {
  const A: KontekstElement = { id: "a", label: "Rad A" };
  const B: KontekstElement = { id: "b", label: "Rad B" };

  it("keeps its own error: the chip change it made itself is not a later one", async () => {
    let settListe: (l: KontekstElement[]) => void = () => {};
    function Vert() {
      const [liste, sett] = useState([A, B]);
      settListe = sett;
      return <AiBar tolkKommando={tolk} send={() => strom()} kontekst={KONTEKST} kontekstListe={liste}
        onFjernKontekst={() => {}} />;
    }
    act(() => rot.render(<Vert />));
    kjorMock.mockImplementationOnce((async () => {
      await new Promise((f) => setTimeout(f, 40));
      settListe([A]);
      return { ok: false, feil: "1 av 2 feilet" };
    }) as never);
    skriv("w fre");
    await enter();
    await act(async () => { await new Promise((f) => setTimeout(f, 120)); });
    expect(en(".cw-bar-hint")?.textContent).toContain("1 av 2 feilet");
    act(() => settListe([]));
    expect(en(".cw-bar-hint")?.textContent).not.toContain("1 av 2 feilet");
  });
});

describe("review follow-ups", () => {
  const A: KontekstElement = { id: "a", label: "Rad A" };

  it("a chip message does not read the whole last answer again: the status region is not atomic", async () => {
    tegn(() => strom({ type: "tekst", delta: "Et langt svar" }, { type: "ferdig" }), {
      kontekstListe: [A], onFjernKontekst: () => {},
    });
    await spor("hva haster?");
    expect(region()!.textContent).toContain("Et langt svar");
    expect(region()!.getAttribute("aria-atomic")).toBe("false");
  });

  it("a held Enter on «Prøv igjen», oldest or last, is ignored; the first press is not", async () => {
    const send = tegn(() => strom({ type: "feil", melding: "Nei." }));
    await spor("a");
    await spor("b");
    const knapper = [...vert.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === "Prøv igjen");
    expect(knapper).toHaveLength(2);
    for (const k of knapper) {
      const tast = (repeat: boolean) => {
        const e = new KeyboardEvent("keydown", { key: "Enter", repeat, bubbles: true, cancelable: true });
        k.dispatchEvent(e);
        return e.defaultPrevented;
      };
      expect(tast(true)).toBe(true);
      expect(tast(false)).toBe(false);
    }
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("on a computer a caret the user put at the start stays when the last chip goes", async () => {
    let liste = [A];
    const tegnListe = () => act(() => rot.render(
      <AiBar tolkKommando={tolk} send={() => strom()} kontekst={KONTEKST} kontekstListe={liste}
        onFjernKontekst={(id) => { liste = liste.filter((k) => k.id !== id); tegnListe(); }} />));
    tegnListe();
    skriv("mitt utkast");
    act(() => felt().focus());
    act(() => felt().setSelectionRange(0, 0));
    const fjern = [...vert.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.getAttribute("aria-label") === "Fjern Rad A")!;
    act(() => fjern.focus());
    await act(async () => fjern.click());
    expect(document.activeElement).toBe(felt());
    expect([felt().selectionStart, felt().selectionEnd]).toEqual([0, 0]);
  });
});

describe("what had no test", () => {
  it("Send clicked on a command runs it and sends nothing", async () => {
    kjorMock.mockClear();
    const send = tegn(() => strom({ type: "ferdig" }));
    skriv("w fre");
    await act(async () => knapp("Send")!.click());
    expect(kjorMock).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it("erstatt replaces the text so far", async () => {
    tegn(() => strom(
      { type: "tekst", delta: "Første forsøk" }, { type: "erstatt", tekst: "Ryddet svar" }, { type: "ferdig" },
    ));
    await spor("hva haster?");
    expect(en(".cw-bar-svar")?.textContent).toBe("Ryddet svar");
  });

  it("renderData draws a data part, tells it that the question looked like a command, and is optional", async () => {
    const send: Send<K> = () => strom({ type: "data", navn: "kort", verdi: { n: 3 } }, { type: "ferdig" });
    const tegnData = vi.fn((d: { navn: string; verdi: unknown }, info: { nestenKommando: boolean }): ReactNode =>
      `${d.navn}:${(d.verdi as { n: number }).n}:${info.nestenKommando}`);
    const nesten: TolkKommando<K> = (t) => ({ slag: "ai", tekst: t.trim(), nestenKommando: true });
    tegn(send, { renderData: tegnData, tolkKommando: nesten });
    await spor("w fre");
    expect(en(".cw-bar-data")?.getAttribute("data-navn")).toBe("kort");
    expect(en(".cw-bar-data")?.textContent).toBe("kort:3:true");
    tegn(send, { tolkKommando: nesten });
    expect(en(".cw-bar-data")).toBeNull();
  });

  it("«Nytt svar» appears when scrolled up, and a click goes to the bottom and hides it", async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(1000);
    const s = styrt();
    tegn(s.send);
    await spor("hva haster?");
    const t = en(".cw-bar-thread")!;
    t.scrollTop = 1000;
    await act(async () => { await new Promise((f) => setTimeout(f, 80)); });
    await act(async () => {
      t.dispatchEvent(new Event("scroll"));
      t.dispatchEvent(new WheelEvent("wheel", { deltaY: -50 }));
      t.scrollTop = 300;
      t.dispatchEvent(new Event("scroll"));
      t.dispatchEvent(new Event("scrollend"));
    });
    await s.slipp({ type: "tekst", delta: "Mer" });
    expect(en(".cw-bar-jump")?.textContent).toBe("Nytt svar");
    await act(async () => en(".cw-bar-jump")!.click());
    expect(t.scrollTop).toBe(1000);
    expect(en(".cw-bar-jump")).toBeNull();
  });

  it("the pill opens the sheet and the sheet's close button brings the pill back", async () => {
    telefon();
    tegn(() => strom());
    expect(en(".cw-bar-sheet")).toBeNull();
    await act(async () => en(".cw-bar-pill")!.click());
    expect(en(".cw-bar-sheet")).not.toBeNull();
    expect(en(".cw-bar-pill")).toBeNull();
    await act(async () => knapp("Lukk")!.click());
    expect(en(".cw-bar-sheet")).toBeNull();
    expect(en(".cw-bar-pill")).not.toBeNull();
  });

  it("the message a thrown kjor carries never shows, sync or async", async () => {
    tegn(() => strom());
    kjorMock.mockImplementationOnce(() => { throw new Error("SECRET-intern-detalj"); });
    skriv("w fre");
    await enter();
    expect(vert.textContent).toContain("Kommandoen feilet.");
    expect(vert.textContent).not.toContain("SECRET");
    kjorMock.mockImplementationOnce(() => Promise.reject(new Error("SECRET-async-detalj")));
    await enter();
    expect(vert.textContent).toContain("Kommandoen feilet.");
    expect(vert.textContent).not.toContain("SECRET");
  });
});
