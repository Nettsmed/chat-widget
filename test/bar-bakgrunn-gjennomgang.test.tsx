// @vitest-environment jsdom
// Review round for background conversations: every local end gives the hold mark at one place, a hand-in merges per
// turn id, a retry sends what was sent first, one source of truth for «busy», and «on screen» needs a visible tab.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiBar, SamtaleLeverandor, jobbTilSamtale, lagSamtaleLager,
  type BarHendelse, type BarUtsending, type SamtaleLager,
} from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** One open stream the test feeds by hand. */
type Kanal = {
  melding: BarUtsending; signal: AbortSignal;
  push: (h: BarHendelse) => void; slutt: () => void; kast: (e: unknown) => void;
  /** With `treg`: lets the stream close (it closes slowly after its last event, as a network stream does). */
  lukk: () => void;
};

function lagSend(treg = false) {
  const kanaler: Kanal[] = [];
  const send = (melding: BarUtsending, _k: unknown, signal: AbortSignal): AsyncIterable<BarHendelse> => {
    const ko: (BarHendelse | { kast: unknown } | null)[] = [];
    let vekk: (() => void) | null = null;
    const gi = (x: BarHendelse | { kast: unknown } | null) => { ko.push(x); vekk?.(); };
    let lukk = () => {};
    const port = new Promise<void>((r) => { lukk = r; });
    kanaler.push({
      melding, signal, push: gi, slutt: () => gi(null), kast: (e) => gi({ kast: e }), lukk: () => lukk(),
    });
    signal.addEventListener("abort", () => gi(null));
    return {
      async *[Symbol.asyncIterator]() {
        try {
          for (;;) {
            if (ko.length === 0) await new Promise<void>((r) => { vekk = r; });
            const x = ko.shift()!;
            if (x === null) return;
            if ("kast" in x) throw x.kast;
            yield x;
          }
        } finally {
          if (treg) await port;
        }
      },
    };
  };
  return { send, kanaler };
}

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const K = {};
const ferdig: BarHendelse = { type: "ferdig", id: "svar" };
const tur0 = (lager: SamtaleLager, id = "c1") => lager.les().samtaler.find((s) => s.id === id)!.traad.turer[0]!;
const kort = (n: number) => [{ navn: "forslag", verdi: { rader: [n] } }];
const synlighet = (verdi: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => verdi });
  document.dispatchEvent(new Event("visibilitychange"));
};
afterEach(() => { delete (document as { visibilityState?: unknown }).visibilityState; });

describe("1. every local end off screen gives the hold mark, at one place", () => {
  it("stopped off screen: marked, no toast", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    const varsel = vi.fn();
    lager.abonnerVarsel(varsel);
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.push({ type: "data", navn: "forslag", verdi: 1 });
    await tick();
    lager.stopp("c1");
    expect([tur0(lager).tilstand, tur0(lager).ferdigUtenSyn]).toEqual(["stoppet", true]);
    expect(varsel).not.toHaveBeenCalled();
  });

  it("stopped on screen: not marked", async () => {
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    lager.settSynlig("c1");
    lager.sporr("c1", "Q", { send, kontekst: K });
    lager.stopp("c1");
    expect([tur0(lager).tilstand, tur0(lager).ferdigUtenSyn]).toEqual(["stoppet", undefined]);
  });

  it("a send that throws its own AbortError off screen: marked", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.push({ type: "data", navn: "forslag", verdi: 1 });
    kanaler[0]!.kast(Object.assign(new Error("x"), { name: "AbortError" }));
    await tick();
    expect([tur0(lager).tilstand, tur0(lager).ferdigUtenSyn]).toEqual(["stoppet", true]);
  });
});

describe("2. a hand-in merges per turn id and never removes a turn it does not mention", () => {
  const q = (n: number, status: "running" | "done" = "done") =>
    jobbTilSamtale({ id: "c1", sporsmal: `Q${n}`, turId: `m${n}`, status, start: n * 10, tekst: `A${n}` });
  const ider = (lager: SamtaleLager) => lager.les().samtaler.find((s) => s.id === "c1")!.traad.turer.map((t) => t.id);

  it("the recipe jobs.map(jobbTilSamtale) keeps all three turns, oldest first", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([q(1), q(2), q(3)]);
    expect(ider(lager)).toEqual(["m1", "m2", "m3"]);
    expect(lager.les().samtaler).toHaveLength(1);
  });

  it("the newest first gives the same thread, and the title is the first question", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([q(3), q(2), q(1)]);
    expect(ider(lager)).toEqual(["m1", "m2", "m3"]);
    expect(lager.les().samtaler[0]!.tittel).toBe("Q1");
  });

  it("a poll with only the last job removes nothing", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([q(1), q(2), q(3, "running")]);
    lager.leggInn([q(3)]);
    expect(ider(lager)).toEqual(["m1", "m2", "m3"]);
    expect(lager.les().samtaler[0]!.traad.turer[2]!.tilstand).toBe("ferdig");
  });
});

describe("3. «Prøv igjen» sends exactly what was sent first", () => {
  it("chips survive a lost stream and a hand-in of failed", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager({ onMistet: () => {} });
    const chips = [{ id: "1", label: "Rad" }];
    lager.sporr("c1", "Q", { send, kontekst: K, kontekstListe: chips });
    kanaler[0]!.kast(new TypeError("network"));
    await tick();
    const id = tur0(lager).id;
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: id, status: "failed", start: 1 })]);
    lager.provIgjen("c1", id, { send, kontekst: K });
    expect(kanaler[1]!.melding.kontekstListe).toEqual(chips);
    lager.avslutt();
  });
});

describe("4. one «busy», and a question that was not taken is not cleared", () => {
  let rot: Root;
  let vert: HTMLDivElement;
  beforeEach(() => { vert = document.createElement("div"); document.body.append(vert); rot = createRoot(vert); });
  afterEach(() => { act(() => rot.unmount()); vert.remove(); });
  const tolk = (t: string) => (t.trim() ? { slag: "ai" as const, tekst: t.trim() } : { slag: "tom" as const });
  const felt = () => vert.querySelector<HTMLTextAreaElement>("textarea")!;
  async function skriv(tekst: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    await act(async () => { setter?.call(felt(), tekst); felt().dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => {
      felt().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
  }
  const bar = (lager: SamtaleLager, send: ReturnType<typeof lagSend>["send"], kontekstListe?: never[]) => (
    <SamtaleLeverandor lager={lager}>
      <AiBar tolkKommando={tolk} send={send} kontekst={K} {...(kontekstListe ? { kontekstListe } : {})} />
    </SamtaleLeverandor>
  );

  it("Enter after «ferdig» but before the stream closed sends the question", async () => {
    const { send, kanaler } = lagSend(true);
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await skriv("Første");
    kanaler[0]!.push(ferdig);
    await tick();
    await skriv("Andre");
    expect(kanaler).toHaveLength(2);
    expect(felt().value).toBe("");
    lager.avslutt();
  });

  it("while one really runs, the second question is kept in the field", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await skriv("Første");
    await skriv("Andre");
    expect(kanaler).toHaveLength(1);
    expect(felt().value).toBe("Andre");
    lager.avslutt();
  });

  it("the store says the same: sporr after «ferdig» is taken", async () => {
    const { send, kanaler } = lagSend(true);
    const lager = lagSamtaleLager();
    lager.sporr("c1", "Første", { send, kontekst: K });
    kanaler[0]!.push(ferdig);
    await tick();
    expect(lager.sporr("c1", "Andre", { send, kontekst: K })).toBe(true);
    lager.avslutt();
  });

  it("an empty chip list stays an empty list on «Prøv igjen»", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send, [])));
    await skriv("Første");
    expect(kanaler[0]!.melding.kontekstListe).toEqual([]);
    kanaler[0]!.kast(new TypeError("network"));
    await tick();
    const prov = [...vert.querySelectorAll("button")].find((b) => b.textContent === "Prøv igjen")!;
    await act(async () => { prov.click(); });
    expect(kanaler[1]!.melding.kontekstListe).toEqual([]);
    lager.avslutt();
  });
});

describe("5. onLest when an answer ends on screen", () => {
  it("on screen: called; off screen: not", async () => {
    const { send, kanaler } = lagSend();
    const onLest = vi.fn();
    const lager = lagSamtaleLager({ onLest });
    lager.settSynlig("a");
    lager.sporr("a", "A", { send, kontekst: K });
    lager.sporr("b", "B", { send, kontekst: K });
    kanaler[1]!.push(ferdig);
    await tick();
    expect(onLest).not.toHaveBeenCalled();
    kanaler[0]!.push(ferdig);
    await tick();
    expect(onLest).toHaveBeenCalledWith("a");
  });
});

describe("6. jobbId on onStopp and onMistet", () => {
  it("onStopp carries the jobbId the app handed in", () => {
    const onStopp = vi.fn();
    const lager = lagSamtaleLager({ onStopp });
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", jobbId: "J1", status: "running", start: 1 })]);
    lager.stopp("c1");
    expect(onStopp).toHaveBeenCalledWith({ samtaleId: "c1", turId: "m1", jobbId: "J1" });
  });

  it("onMistet carries the jobbId that send was given", async () => {
    const { send, kanaler } = lagSend();
    const onMistet = vi.fn();
    const lager = lagSamtaleLager({ onMistet });
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.kast(new TypeError("network"));
    await tick();
    expect(onMistet).toHaveBeenCalledWith({ samtaleId: "c1", turId: tur0(lager).id, jobbId: kanaler[0]!.melding.jobbId });
    lager.avslutt();
  });
});

describe("7. an AbortError the bar did not cause", () => {
  const abort = () => Object.assign(new Error("x"), { name: "AbortError" });
  it("with onMistet it is a lost stream: the turn keeps running", async () => {
    const { send, kanaler } = lagSend();
    const onMistet = vi.fn();
    const lager = lagSamtaleLager({ onMistet });
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.kast(abort());
    await tick();
    expect(tur0(lager).tilstand).not.toBe("stoppet");
    expect(onMistet).toHaveBeenCalledTimes(1);
    lager.avslutt();
  });
  it("without onMistet it stays a quiet stop", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.kast(abort());
    await tick();
    expect(tur0(lager).tilstand).toBe("stoppet");
  });
});

describe("8. fjern", () => {
  it("on the shown conversation it clears valgt", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1 })]);
    lager.velg("c1");
    lager.fjern("c1");
    expect(lager.les().valgt).not.toBe("c1");
    expect(lager.les().samtaler).toHaveLength(0);
  });

  it("from a toast listener it does not bring the conversation back", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.abonnerVarsel((v) => lager.fjern(v.samtaleId));
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.push(ferdig);
    await tick();
    expect(lager.les().samtaler).toHaveLength(0);
  });
});

describe("9. a conversation with no turns", () => {
  it("does not show as running, and handing it in twice does not throw", () => {
    const lager = lagSamtaleLager();
    const tom = { id: "t", traad: { id: "t", turer: [] } };
    expect(() => { lager.leggInn([tom]); lager.leggInn([tom]); }).not.toThrow();
    expect(lager.les().samtaler[0]!.status).not.toBe("kjorer");
  });
});

describe("10. a running copy without text", () => {
  it("does not wipe the partial answer", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "running", start: 1, tekst: "delvis" })]);
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "running", start: 1 })]);
    expect(tur0(lager).tekst).toBe("delvis");
  });
});

describe("11. on screen needs a visible tab", () => {
  it("the tab is hidden when the answer ends: held, unread, and the toast", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    const varsel = vi.fn();
    lager.abonnerVarsel(varsel);
    lager.settSynlig("c1");
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.push({ type: "data", navn: "forslag", verdi: 1 });
    synlighet("hidden");
    kanaler[0]!.push(ferdig);
    await tick();
    expect([tur0(lager).ferdigUtenSyn, lager.les().samtaler[0]!.lest]).toEqual([true, false]);
    expect(varsel).toHaveBeenCalledTimes(1);
    synlighet("visible");
    expect(lager.les().samtaler[0]!.lest).toBe(true);
    expect(tur0(lager).ferdigUtenSyn).toBe(true);
  });

  it("hidden and back before the end: not held", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.settSynlig("c1");
    lager.sporr("c1", "Q", { send, kontekst: K });
    synlighet("hidden");
    synlighet("visible");
    kanaler[0]!.push({ type: "data", navn: "forslag", verdi: 1 });
    kanaler[0]!.push(ferdig);
    await tick();
    expect([tur0(lager).ferdigUtenSyn, lager.les().samtaler[0]!.lest]).toEqual([undefined, true]);
  });

  it("a finished copy handed in while the tab is hidden is held", () => {
    const lager = lagSamtaleLager();
    lager.settSynlig("c1");
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "running", start: 1 })]);
    synlighet("hidden");
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, data: kort(1) })]);
    expect(tur0(lager).ferdigUtenSyn).toBe(true);
  });
});

// ---------- second review ----------

describe("a. an answer that ends in a hidden tab is not marked read, with a real bar", () => {
  let rot: Root;
  let vert: HTMLDivElement;
  beforeEach(() => { vert = document.createElement("div"); document.body.append(vert); rot = createRoot(vert); });
  afterEach(() => { act(() => rot.unmount()); vert.remove(); });
  const tolk = (t: string) => (t.trim() ? { slag: "ai" as const, tekst: t.trim() } : { slag: "tom" as const });
  async function skriv(tekst: string) {
    const felt = vert.querySelector<HTMLTextAreaElement>("textarea")!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    await act(async () => { setter?.call(felt, tekst); felt.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => {
      felt.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
  }

  it("hidden, then «ferdig»: no onLest, unread, held; visible again: onLest once, still held; a reload is held", async () => {
    const { send, kanaler } = lagSend();
    const onLest = vi.fn();
    const lager = lagSamtaleLager({ onLest });
    await act(async () => rot.render(
      <SamtaleLeverandor lager={lager}><AiBar tolkKommando={tolk} send={send} kontekst={K} /></SamtaleLeverandor>,
    ));
    await skriv("Spørsmål");
    kanaler[0]!.push({ type: "data", navn: "forslag", verdi: { rader: [1] } });
    await tick();
    synlighet("hidden");
    kanaler[0]!.push(ferdig);
    await tick();
    const s = lager.les().samtaler[0]!;
    expect(onLest).not.toHaveBeenCalled();
    expect([s.lest, s.traad.turer[0]!.ferdigUtenSyn]).toEqual([false, true]);
    // What the server knows now (it was never told «read») handed to a new store after a reload.
    const nytt = lagSamtaleLager();
    nytt.leggInn([jobbTilSamtale({
      id: s.id, sporsmal: "Spørsmål", turId: s.traad.turer[0]!.id, status: "done", start: s.start,
      tekst: s.traad.turer[0]!.tekst, data: s.traad.turer[0]!.data, lest: onLest.mock.calls.length > 0,
    })]);
    expect(nytt.les().samtaler[0]!.traad.turer[0]!.ferdigUtenSyn).toBe(true);
    await act(async () => synlighet("visible"));
    expect(onLest).toHaveBeenCalledTimes(1);
    expect(lager.les().samtaler[0]!.lest).toBe(true);
    expect(lager.les().samtaler[0]!.traad.turer[0]!.ferdigUtenSyn).toBe(true);
    lager.avslutt();
  });
});

describe("b. «not read» across the jobs of one conversation", () => {
  const q = (n: number, lest: boolean) =>
    jobbTilSamtale({ id: "c1", sporsmal: `Q${n}`, turId: `m${n}`, status: "done", start: n * 10, tekst: `A${n}`, lest });
  const lest = (lager: SamtaleLager) => lager.les().samtaler[0]!.lest;

  it("unread if any finished job is unread, in any order, and the same poll twice says the same", () => {
    for (const jobber of [[q(1, false), q(2, true)], [q(2, true), q(1, false)]]) {
      const lager = lagSamtaleLager();
      lager.leggInn(jobber);
      expect(lest(lager)).toBe(false);
      lager.leggInn(jobber);
      expect(lest(lager)).toBe(false);
    }
  });

  it("all read is read", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([q(1, true), q(2, true)]);
    expect(lest(lager)).toBe(true);
  });

  it("read on screen here, then an older poll that only repeats the same turns: still read", () => {
    const onLest = vi.fn();
    const lager = lagSamtaleLager({ onLest });
    lager.leggInn([q(1, false), q(2, true)]);
    lager.apne("c1");
    lager.settSynlig("c1");
    expect(lest(lager)).toBe(true);
    lager.leggInn([q(1, false), q(2, true)]);
    expect(lest(lager)).toBe(true);
  });
});

describe("c. a stream that ended but never closes, and another tab starts a job", () => {
  it("Stopp stops that job and calls onStopp", async () => {
    const { send, kanaler } = lagSend(true);
    const onStopp = vi.fn();
    const lager = lagSamtaleLager({ onStopp });
    lager.sporr("c1", "Q1", { send, kontekst: K });
    kanaler[0]!.push(ferdig);
    await tick();
    lager.leggInn([jobbTilSamtale({
      id: "c1", sporsmal: "Q2", turId: "m2", status: "running", start: Date.now() + 1000,
    })]);
    expect(lager.les().samtaler[0]!.status).toBe("kjorer");
    lager.stopp("c1");
    expect(onStopp).toHaveBeenCalledWith({ samtaleId: "c1", turId: "m2" });
    expect(lager.les().samtaler[0]!.traad.turer.at(-1)!.tilstand).toBe("stoppet");
  });
});

describe("d. the newest job of a turn decides, by start", () => {
  const j = (n: number, status: "failed" | "running") =>
    jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", jobbId: `J${n}`, status, start: n * 10 });
  it("failed J1 and running J2: running, in either order and twice", () => {
    for (const jobber of [[j(1, "failed"), j(2, "running")], [j(2, "running"), j(1, "failed")]]) {
      const lager = lagSamtaleLager();
      lager.leggInn(jobber);
      lager.leggInn(jobber);
      const s = lager.les().samtaler[0]!;
      expect([s.status, s.traad.turer.length, s.traad.turer[0]!.tilstand]).toEqual(["kjorer", 1, "strommer"]);
    }
  });
});

describe("e. the status region says the answer of the conversation on screen, not one in the background", () => {
  let rot: Root;
  let vert: HTMLDivElement;
  beforeEach(() => { vert = document.createElement("div"); document.body.append(vert); rot = createRoot(vert); });
  afterEach(() => { act(() => rot.unmount()); vert.remove(); });
  const tolk = (t: string) => (t.trim() ? { slag: "ai" as const, tekst: t.trim() } : { slag: "tom" as const });
  async function skriv(tekst: string) {
    const felt = vert.querySelector<HTMLTextAreaElement>("textarea")!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    await act(async () => { setter?.call(felt, tekst); felt.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => {
      felt.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
  }
  const region = () => vert.querySelector('[role="status"][aria-atomic="false"]')!.textContent;

  it("an answer that ends while the thread is hidden is not read out, and opening it again is silent", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(
      <SamtaleLeverandor lager={lager}><AiBar tolkKommando={tolk} send={send} kontekst={K} /></SamtaleLeverandor>,
    ));
    await skriv("Spørsmål");
    const skjul = [...vert.querySelectorAll("button")].find((b) => b.textContent === "Skjul, la den jobbe")!;
    await act(async () => { skjul.click(); });
    kanaler[0]!.push({ type: "tekst", delta: "Svaret i bakgrunnen" });
    kanaler[0]!.push(ferdig);
    await tick();
    expect(region()).not.toContain("Svaret i bakgrunnen");
    await act(async () => { lager.apne(lager.les().valgt); });
    expect(region()).not.toContain("Svaret i bakgrunnen");
    lager.avslutt();
  });
});

describe("f. a held Tab, arrow or PageDown is not blocked on «Prøv igjen»", () => {
  let rot: Root;
  let vert: HTMLDivElement;
  beforeEach(() => { vert = document.createElement("div"); document.body.append(vert); rot = createRoot(vert); });
  afterEach(() => { act(() => rot.unmount()); vert.remove(); });

  it("only a repeated Enter and Space are stopped", async () => {
    const { send, kanaler } = lagSend();
    const tolk = (t: string) => (t.trim() ? { slag: "ai" as const, tekst: t.trim() } : { slag: "tom" as const });
    await act(async () => rot.render(<AiBar tolkKommando={tolk} send={send} kontekst={K} />));
    const felt = vert.querySelector<HTMLTextAreaElement>("textarea")!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    await act(async () => { setter?.call(felt, "Q"); felt.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => {
      felt.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
    kanaler[0]!.kast(new TypeError("network"));
    await tick();
    const prov = [...vert.querySelectorAll("button")].find((b) => b.textContent === "Prøv igjen")!;
    const trykk = (key: string, repeat: boolean) => {
      const e = new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true });
      prov.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(["Tab", "ArrowDown", "PageDown"].map((k) => trykk(k, true))).toEqual([false, false, false]);
    expect([trykk("Enter", true), trykk(" ", true), trykk("Enter", false)]).toEqual([true, true, false]);
  });
});
