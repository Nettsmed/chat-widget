// @vitest-environment jsdom
// The bar UI against the contract: Enter runs a command or sends a question, ⌘⏎ always sends, Stop aborts quietly,
// a `feil` offers «Prøv igjen». A command never runs before Enter.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, type AiBarProps, type BarHendelse, type BarTraad, type Send, type TolkKommando } from "../bar";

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
});

function oppsett(send: Send<K>, ekstra: Partial<AiBarProps<K>> = {}) {
  const kjor = vi.fn(async () => ({ ok: true as const, melding: "Venter på · review fre" }));
  const tolk = vi.fn<TolkKommando<K>>((tekst) => {
    const t = tekst.trim();
    if (!t) return { slag: "tom" };
    if (t.startsWith("w")) return { slag: "grep", beskrivelse: "Venter på", kjor };
    if (t === "pri") return { slag: "feil", feil: "Prioriteten mangler." };
    return { slag: "ai", tekst: t };
  });
  const sendSpy = vi.fn(send);
  act(() => rot.render(<AiBar tolkKommando={tolk} send={sendSpy} kontekst={KONTEKST} {...ekstra} />));
  return { kjor, tolk, send: sendSpy };
}

const felt = () => vert.querySelector("textarea") as HTMLTextAreaElement;
const knapp = (navn: string) =>
  [...vert.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === navn || b.textContent === navn);

function skriv(tekst: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), tekst);
    felt().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function enter(valg: { metaKey?: boolean } = {}) {
  await act(async () => {
    felt().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...valg }));
  });
}

async function* strom(...hendelser: BarHendelse[]): AsyncGenerator<BarHendelse> {
  yield* hendelser;
}

/** A stream that sends one status, then waits for the abort and returns quietly. */
const ventTilAvbrutt: Send<K> = async function* (_m, _k, signal) {
  yield { type: "status", tekst: "Leser oppgaven …" };
  await new Promise<void>((ferdig) => signal.addEventListener("abort", () => ferdig(), { once: true }));
};

const svar: Send<K> = () => strom({ type: "tekst", delta: "Hei" }, { type: "ferdig", id: "s1" });

describe("AiBar: Enter and ⌘⏎", () => {
  it("typing a command draws its hint and never runs it", () => {
    const { kjor, tolk, send } = oppsett(svar);
    skriv("w fre");
    expect(tolk).toHaveBeenCalledWith("w fre", KONTEKST);
    expect(vert.querySelector(".cw-bar-hint")?.textContent).toContain("Venter på");
    expect(kjor).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("Enter on a grep calls kjor and not send", async () => {
    const { kjor, send } = oppsett(svar);
    skriv("w fre");
    await enter();
    expect(kjor).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    expect(felt().value).toBe("");
    expect(vert.querySelector(".cw-bar-hint")?.textContent).toContain("Venter på · review fre");
  });

  it("Enter on an ai reading calls send with the text and the history", async () => {
    const { kjor, send } = oppsett(svar);
    skriv("hva haster?");
    await enter();
    expect(kjor).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toEqual({ tekst: "hva haster?", historikk: [] });
    expect(send.mock.calls[0]?.[1]).toBe(KONTEKST);
    expect(vert.querySelector(".cw-bar-svar")?.textContent).toContain("Hei");
    skriv("og så?");
    await enter();
    expect(send.mock.calls[1]?.[0]).toEqual({
      tekst: "og så?",
      historikk: [{ rolle: "bruker", tekst: "hva haster?" }, { rolle: "assistent", tekst: "Hei", id: "s1" }],
    });
  });

  it("⌘⏎ calls send on a grep and does not run it", async () => {
    const { kjor, send } = oppsett(svar);
    skriv("w fre");
    await enter({ metaKey: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0].tekst).toBe("w fre");
    expect(kjor).not.toHaveBeenCalled();
  });

  it("Enter on a feil reading shows the error and sends nothing", async () => {
    const { kjor, send } = oppsett(svar);
    skriv("pri");
    await enter();
    expect(vert.querySelector(".cw-bar-hint")?.textContent).toBe("Prioriteten mangler.");
    expect(send).not.toHaveBeenCalled();
    expect(kjor).not.toHaveBeenCalled();
    expect(felt().value).toBe("pri");
  });
});

describe("AiBar: Stop and errors", () => {
  it("Stop aborts the signal and shows «Stoppet»", async () => {
    const { send } = oppsett(ventTilAvbrutt);
    skriv("hva haster?");
    await enter();
    const signal = send.mock.calls[0]?.[2] as AbortSignal;
    expect(vert.textContent).toContain("Leser oppgaven …");
    expect(signal.aborted).toBe(false);
    await act(async () => knapp("Stopp")?.click());
    expect(signal.aborted).toBe(true);
    expect(vert.querySelector(".cw-bar-stopped")?.textContent).toBe("Stoppet");
    expect(vert.querySelector(".cw-bar-error")).toBeNull();
    expect(knapp("Send")).toBeDefined();
  });

  it("a thrown AbortError is a quiet stop", async () => {
    oppsett(async function* () {
      yield { type: "tekst", delta: "Halv" };
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    });
    skriv("hva haster?");
    await enter();
    expect(vert.querySelector(".cw-bar-stopped")?.textContent).toBe("Stoppet");
    expect(vert.querySelector(".cw-bar-error")).toBeNull();
  });

  it("feil shows «Prøv igjen», which resends the same question", async () => {
    let n = 0;
    const { send } = oppsett(() => (n++ === 0
      ? strom({ type: "status", tekst: "Leser" }, { type: "feil", melding: "Fikk ikke svar." })
      : strom({ type: "tekst", delta: "Svar" }, { type: "ferdig" })));
    skriv("hva haster?");
    await enter();
    expect(vert.querySelector(".cw-bar-error")?.textContent).toContain("Fikk ikke svar.");
    await act(async () => knapp("Prøv igjen")?.click());
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]?.[0]).toEqual({ tekst: "hva haster?", historikk: [] });
    expect(vert.querySelector(".cw-bar-error")).toBeNull();
    expect(vert.querySelectorAll(".cw-bar-turn")).toHaveLength(1);
    expect(vert.querySelector(".cw-bar-svar")?.textContent).toContain("Svar");
  });

  it("a thrown error shows the generic text, never its own message", async () => {
    oppsett(async function* () {
      yield { type: "status", tekst: "Leser" };
      throw new Error("ANTHROPIC_API_KEY invalid at provider");
    });
    skriv("hva haster?");
    await enter();
    const feil = vert.querySelector(".cw-bar-error")?.textContent ?? "";
    expect(feil).toContain("Svaret stoppet før det var ferdig.");
    expect(feil).not.toContain("ANTHROPIC");
    expect(knapp("Prøv igjen")).toBeDefined();
  });
});

describe("AiBar: keys, texts and a controlled thread", () => {
  it("⌘J focuses the field and Esc hides the thread", async () => {
    oppsett(svar);
    skriv("hva haster?");
    await enter();
    act(() => felt().blur());
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true, bubbles: true })); });
    expect(document.activeElement).toBe(felt());
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(vert.querySelector(".cw-bar-thread")).toBeNull();
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", ctrlKey: true, bubbles: true })); });
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
  });

  it("texts are props", async () => {
    oppsett(ventTilAvbrutt, { tekster: { stopp: "Stop", stoppet: "Stopped" } });
    skriv("q");
    await enter();
    await act(async () => knapp("Stop")?.click());
    expect(vert.querySelector(".cw-bar-stopped")?.textContent).toBe("Stopped");
  });

  it("a controlled thread goes through onTraadEndret and renders what the app passes", async () => {
    let lagret: BarTraad = { turer: [] };
    const onTraadEndret = vi.fn((t: BarTraad) => { lagret = t; });
    const { send } = oppsett(svar, { traad: lagret, onTraadEndret });
    skriv("hva haster?");
    await enter();
    expect(send).toHaveBeenCalledTimes(1);
    expect(lagret.turer[0]).toMatchObject({ sporsmal: "hva haster?", tekst: "Hei", tilstand: "ferdig", svarId: "s1" });
    act(() => rot.render(
      <AiBar tolkKommando={() => ({ slag: "tom" })} send={send} kontekst={KONTEKST} traad={lagret}
        onTraadEndret={onTraadEndret} />,
    ));
    expect(vert.querySelector(".cw-bar-svar")?.textContent).toContain("Hei");
  });
});

describe("AiBar: a running command and stale turns", () => {
  /** A `kjor` that stays pending until `slipp` is called. */
  function ventendeKjor(kjor: ReturnType<typeof oppsett>["kjor"]) {
    let slipp: () => void = () => {};
    kjor.mockImplementation(() => new Promise((ferdig) => {
      slipp = () => ferdig({ ok: true as const, melding: "Venter på · review fre" });
    }));
    return () => slipp();
  }

  it("two Enters while a command runs call kjor once", async () => {
    const { kjor } = oppsett(svar);
    const slipp = ventendeKjor(kjor);
    skriv("w fre");
    await enter();
    await enter();
    expect(kjor).toHaveBeenCalledTimes(1);
    await act(async () => slipp());
  });

  it("text typed while a command runs stays in the field", async () => {
    const { kjor } = oppsett(svar);
    const slipp = ventendeKjor(kjor);
    skriv("w fre");
    await enter();
    skriv("neste spørsmål");
    await act(async () => slipp());
    expect(felt().value).toBe("neste spørsmål");
  });

  it("a kjor that throws synchronously shows the error hint and does not lock the field", async () => {
    const { kjor } = oppsett(svar);
    kjor.mockImplementationOnce(() => { throw new Error("intern detalj"); });
    skriv("w fre");
    await enter();
    expect(vert.querySelector(".cw-bar-hint")?.textContent).toContain("Kommandoen feilet.");
    await enter();
    expect(kjor).toHaveBeenCalledTimes(2);
  });

  it("a stored thread with a streaming turn comes back stopped, and a new question sends", async () => {
    let lagret: BarTraad = {
      turer: [{ id: "t1", sporsmal: "gammel", statuser: [], tekst: "Halv", data: [], tilstand: "strommer" }],
    };
    const onTraadEndret = vi.fn((t: BarTraad) => { lagret = t; });
    const { send } = oppsett(svar, { traad: lagret, onTraadEndret });
    expect(vert.querySelector(".cw-bar-stopped")?.textContent).toBe("Stoppet");
    expect(vert.querySelector(".cw-bar-caret")).toBeNull();
    expect(lagret.turer[0]?.tilstand).toBe("stoppet");
    skriv("ny");
    await enter();
    expect(send).toHaveBeenCalledTimes(1);
  });
});
