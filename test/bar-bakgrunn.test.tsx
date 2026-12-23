// @vitest-environment jsdom
// Background conversations (docs/bar-contract.md § Background conversations): the state lives in a store above the
// bar, so hiding or unmounting the bar never stops a job, and an event never lands in another conversation.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiBar, SamtaleLeverandor, avbruddArsak, jobbTilSamtale, lagSamtaleLager,
  type AiBarHandle, type BarHendelse, type BarUtsending, type RenderData, type SamtaleLager,
} from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** One open stream the test feeds by hand. */
type Kanal = {
  melding: BarUtsending; signal: AbortSignal;
  push: (h: BarHendelse) => void; slutt: () => void; kast: (e: unknown) => void;
};

function lagSend() {
  const kanaler: Kanal[] = [];
  const send = (melding: BarUtsending, _k: unknown, signal: AbortSignal): AsyncIterable<BarHendelse> => {
    const ko: (BarHendelse | { kast: unknown } | null)[] = [];
    let vekk: (() => void) | null = null;
    const gi = (x: BarHendelse | { kast: unknown } | null) => { ko.push(x); vekk?.(); };
    kanaler.push({
      melding, signal, push: gi, slutt: () => gi(null), kast: (e) => gi({ kast: e }),
    });
    signal.addEventListener("abort", () => gi(null));
    return {
      async *[Symbol.asyncIterator]() {
        for (;;) {
          if (ko.length === 0) await new Promise<void>((r) => { vekk = r; });
          const x = ko.shift()!;
          if (x === null) return;
          if ("kast" in x) throw x.kast;
          yield x;
        }
      },
    };
  };
  return { send, kanaler };
}

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const NYTT = (lager: SamtaleLager) => lager.les().samtaler;
const status = (lager: SamtaleLager, id: string) => NYTT(lager).find((s) => s.id === id)?.status;
const K = {};
const ferdig: BarHendelse = { type: "ferdig", id: "svar" };

describe("the store: two answers at once", () => {
  it("«Ny samtale» leaves the running answer running and gives an empty thread", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    const a = lager.les().valgt;
    lager.sporr(a, "Første", { send, kontekst: K });
    const b = lager.ny();
    expect(b).not.toBe(a);
    expect(lager.les().valgt).toBe(b);
    expect(lager.les().samtaler.find((s) => s.id === b)).toBeUndefined();
    lager.sporr(b, "Andre", { send, kontekst: K });
    await tick();
    expect(status(lager, a)).toBe("kjorer");
    expect(status(lager, b)).toBe("kjorer");
    expect(kanaler).toHaveLength(2);
    expect(kanaler[0]!.signal.aborted).toBe(false);
    lager.avslutt();
  });

  it("an event of one conversation never lands in another", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    const a = lager.les().valgt;
    lager.sporr(a, "A", { send, kontekst: K });
    const b = lager.ny();
    lager.sporr(b, "B", { send, kontekst: K });
    lager.velg(a);
    kanaler[1]!.push({ type: "tekst", delta: "svar til B" });
    kanaler[0]!.push({ type: "tekst", delta: "svar til A" });
    kanaler[1]!.push(ferdig);
    await tick();
    const [sa, sb] = [a, b].map((id) => NYTT(lager).find((s) => s.id === id)!);
    expect(sa!.traad.turer.map((t) => t.tekst)).toEqual(["svar til A"]);
    expect(sb!.traad.turer.map((t) => t.tekst)).toEqual(["svar til B"]);
    expect([sa!.status, sb!.status]).toEqual(["kjorer", "ferdig"]);
    lager.avslutt();
  });

  it("send knows its conversation, its message and its job", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    const a = lager.les().valgt;
    lager.sporr(a, "A", { send, kontekst: K });
    lager.sporr(lager.ny(), "B", { send, kontekst: K });
    const [m1, m2] = kanaler.map((k) => k.melding);
    expect(m1!.samtaleId).toBe(a);
    expect(m1!.turId).toBe(NYTT(lager)[0]!.traad.turer[0]!.id);
    expect(new Set([m1!.jobbId, m2!.jobbId, m1!.turId, m2!.turId]).size).toBe(4);
    lager.avslutt();
  });
});

describe("the store: Stopp", () => {
  it("Stopp of one ends it, tells its signal why, and leaves the other running", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    const a = lager.les().valgt;
    lager.sporr(a, "A", { send, kontekst: K });
    const b = lager.ny();
    lager.sporr(b, "B", { send, kontekst: K });
    expect(avbruddArsak(kanaler[0]!.signal)).toBeUndefined();
    lager.stopp(a);
    await tick();
    expect(status(lager, a)).toBe("stoppet");
    expect(avbruddArsak(kanaler[0]!.signal)).toBe("stopp");
    expect(kanaler[0]!.signal.aborted).toBe(true);
    expect(status(lager, b)).toBe("kjorer");
    expect(kanaler[1]!.signal.aborted).toBe(false);
    lager.avslutt();
  });

  it("the reason is an AbortError, so fetch ends quiet, and `avslutt` says «avmontert»", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.sporr(lager.les().valgt, "A", { send, kontekst: K });
    lager.avslutt();
    expect((kanaler[0]!.signal.reason as Error).name).toBe("AbortError");
    expect(avbruddArsak(kanaler[0]!.signal)).toBe("avmontert");
  });

  it("a job without a stream here is stopped through onStopp, a job with one is not", async () => {
    const onStopp = vi.fn();
    const { send } = lagSend();
    const lager = lagSamtaleLager({ onStopp });
    lager.leggInn([jobbTilSamtale({ id: "ekstern", sporsmal: "Fra serveren", turId: "m1", status: "running", start: 1 })]);
    lager.stopp("ekstern");
    expect(onStopp).toHaveBeenCalledWith({ samtaleId: "ekstern", turId: "m1" });
    expect(status(lager, "ekstern")).toBe("stoppet");
    onStopp.mockClear();
    lager.sporr("lokal", "Her", { send, kontekst: K });
    lager.stopp("lokal");
    expect(onStopp).not.toHaveBeenCalled();
    lager.avslutt();
  });
});

describe("the store: hand-back after a reload", () => {
  it("shows a job that still runs as running, from its start", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Lang jobb", turId: "m1", status: "running", start: 1000 })]);
    const s = NYTT(lager)[0]!;
    expect([s.status, s.start, s.tittel]).toEqual(["kjorer", 1000, "Lang jobb"]);
    expect(s.traad.turer[0]!.tilstand).toBe("strommer");
  });

  it("maps the four job states, a finished one keeps its text and its read mark", () => {
    const lager = lagSamtaleLager();
    const j = (id: string, s: "running" | "done" | "failed" | "stopped") =>
      jobbTilSamtale({ id, sporsmal: id, turId: `m-${id}`, status: s, start: 1, tekst: "Svaret", lest: false });
    lager.leggInn([j("a", "running"), j("b", "done"), j("c", "failed"), j("d", "stopped")]);
    expect(NYTT(lager).map((s) => s.status)).toEqual(["kjorer", "ferdig", "feil", "stoppet"]);
    const b = NYTT(lager)[1]!;
    expect([b.lest, b.traad.turer[0]!.tekst]).toEqual([false, "Svaret"]);
  });

  it("a poll that hands back the answer ends the running turn, off screen it is news and not read", () => {
    const lager = lagSamtaleLager();
    const varsler: string[] = [];
    lager.abonnerVarsel((v) => varsler.push(`${v.tittel}:${v.status}`));
    const jobb = (status: "running" | "done") =>
      jobbTilSamtale({ id: "c1", sporsmal: "Jobben", turId: "m1", status, start: 1, tekst: status === "done" ? "Ferdig svar" : "" });
    lager.leggInn([jobb("running")]);
    lager.leggInn([jobb("done")]);
    const s = NYTT(lager)[0]!;
    expect([s.status, s.lest, s.traad.turer[0]!.ferdigUtenSyn]).toEqual(["ferdig", false, true]);
    expect(varsler).toEqual(["Jobben:ferdig"]);
  });

  it("an older copy never takes a finished turn back to running", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.sporr("c1", "Hei", { send, kontekst: K });
    const gammel = NYTT(lager)[0]!;
    kanaler[0]!.push({ type: "tekst", delta: "ok" });
    kanaler[0]!.push(ferdig);
    await tick();
    lager.leggInn([gammel]);
    expect(status(lager, "c1")).toBe("ferdig");
    expect(NYTT(lager)[0]!.traad.turer[0]!.tekst).toBe("ok");
  });

  it("a conversation changed in another tab does not leave a stale copy", () => {
    const lager = lagSamtaleLager();
    const v1 = jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "gammelt" });
    lager.leggInn([v1]);
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "nyere" })]);
    expect(NYTT(lager)).toHaveLength(1);
    expect(NYTT(lager)[0]!.traad.turer[0]!.tekst).toBe("nyere");
  });

  it("a stream that is lost goes on running when the app polls (onMistet), else it fails as before", async () => {
    const onMistet = vi.fn();
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager({ onMistet });
    lager.sporr("c1", "Hei", { send, kontekst: K });
    kanaler[0]!.kast(new TypeError("network"));
    await tick();
    expect(onMistet).toHaveBeenCalledWith({ samtaleId: "c1", jobbId: kanaler[0]!.melding.jobbId, turId: NYTT(lager)[0]!.traad.turer[0]!.id });
    expect(status(lager, "c1")).toBe("kjorer");
    const uten = lagSamtaleLager();
    uten.sporr("c1", "Hei", { send, kontekst: K });
    kanaler[1]!.kast(new TypeError("network"));
    await tick();
    expect(status(uten, "c1")).toBe("feil");
    lager.avslutt();
  });
});

describe("the store: not read", () => {
  it("an answer that ends off screen is not read and marked; on screen it is read", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    const onLest = vi.fn();
    lager.abonner(() => {});
    const a = lager.les().valgt;
    lager.settSynlig(a);
    lager.sporr(a, "A", { send, kontekst: K });
    lager.sporr(lager.ny(), "B", { send, kontekst: K });
    kanaler[0]!.push(ferdig);
    kanaler[1]!.push(ferdig);
    await tick();
    const [sa, sb] = NYTT(lager);
    expect([sa!.lest, sa!.traad.turer[0]!.ferdigUtenSyn]).toEqual([false, true]);
    expect([sb!.lest, sb!.traad.turer[0]!.ferdigUtenSyn]).toEqual([true, undefined]);
    void onLest;
    lager.avslutt();
  });

  it("opening it makes it read and calls onLest", async () => {
    const onLest = vi.fn();
    const lager = lagSamtaleLager({ onLest });
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "x", lest: false })]);
    lager.apne("c1");
    lager.settSynlig("c1");
    expect(NYTT(lager)[0]!.lest).toBe(true);
    expect(onLest).toHaveBeenCalledWith("c1");
  });
});

// ---------- the bar on top of a store ----------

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
  vi.useRealTimers();
});

const mobil = () => vi.stubGlobal("matchMedia", (query: string) => ({
  matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {},
}));
const tolk = (t: string) => (t.trim() ? { slag: "ai" as const, tekst: t.trim() } : { slag: "tom" as const });
const en = <T extends Element>(v: string) => vert.querySelector<T>(v);
const alle = <T extends Element>(v: string) => [...vert.querySelectorAll<T>(v)];
const knapp = (navn: string) => alle<HTMLButtonElement>("button").find((b) => b.textContent === navn || b.getAttribute("aria-label") === navn);

function bar(lager: SamtaleLager, send: ReturnType<typeof lagSend>["send"], ekstra: { ref?: React.Ref<AiBarHandle>; renderData?: RenderData; onApenEndret?: (a: boolean) => void } = {}) {
  return (
    <SamtaleLeverandor lager={lager}>
      <AiBar tolkKommando={tolk} send={send} kontekst={K} {...ekstra} />
    </SamtaleLeverandor>
  );
}

async function skriv(tekst: string) {
  const felt = en<HTMLTextAreaElement>("textarea")!;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(felt, tekst);
    felt.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    felt.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}
const trykk = (el: Element | null | undefined) => act(async () => { (el as HTMLElement).click(); });

describe("AiBar on a store", () => {
  it("hiding the thread, and unmounting the bar, stop nothing", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await skriv("Spørsmål");
    expect(status(lager, lager.les().valgt)).toBe("kjorer");
    await trykk(knapp("Skjul, la den jobbe"));
    expect(kanaler[0]!.signal.aborted).toBe(false);
    expect(status(lager, lager.les().valgt)).toBe("kjorer");
    await act(async () => rot.unmount());
    rot = createRoot(vert);
    expect(kanaler[0]!.signal.aborted).toBe(false);
    expect(lager.les().samtaler[0]!.status).toBe("kjorer");
    kanaler[0]!.push({ type: "tekst", delta: "Mens baren var borte" });
    kanaler[0]!.push(ferdig);
    await tick();
    expect(lager.les().samtaler[0]!.traad.turer[0]!.tekst).toBe("Mens baren var borte");
    lager.avslutt();
  });

  it("Stopp ends it, and the signal says so", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await skriv("Spørsmål");
    await trykk(knapp("Stopp"));
    expect(avbruddArsak(kanaler[0]!.signal)).toBe("stopp");
    expect(lager.les().samtaler[0]!.status).toBe("stoppet");
  });

  it("a new bar over the same store shows the same conversation, and the sheet stays open", async () => {
    mobil();
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    const apen = vi.fn();
    await act(async () => rot.render(bar(lager, send)));
    await trykk(en(".cw-bar-pill"));
    await skriv("Hei");
    expect(en(".cw-bar-sheet")).not.toBeNull();
    await act(async () => rot.unmount());
    rot = createRoot(vert);
    await act(async () => rot.render(bar(lager, send, { onApenEndret: apen })));
    expect(en(".cw-bar-sheet")).not.toBeNull();
    expect(en(".cw-bar-sheet")!.textContent).toContain("Hei");
    expect(apen).toHaveBeenCalledWith(true);
    lager.avslutt();
  });

  it("a conversation opened from the list stays open, and sending or new chips do not switch it", async () => {
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    lager.leggInn([
      jobbTilSamtale({ id: "gammel", sporsmal: "Gammelt", turId: "m1", status: "done", start: 1, tekst: "Før" }),
      jobbTilSamtale({ id: "annen", sporsmal: "Annet", turId: "m2", status: "done", start: 2, tekst: "Annet svar" }),
    ]);
    await act(async () => rot.render(bar(lager, send)));
    act(() => lager.apne("gammel"));
    await skriv("Nytt");
    expect(lager.les().valgt).toBe("gammel");
    await act(async () => rot.render(
      <SamtaleLeverandor lager={lager}>
        <AiBar tolkKommando={tolk} send={send} kontekst={K} kontekstListe={[{ id: "1", label: "Rad" }]} />
      </SamtaleLeverandor>,
    ));
    expect(lager.les().valgt).toBe("gammel");
    expect(en(".cw-bar-thread")!.textContent).toContain("Gammelt");
    lager.avslutt();
  });

  it("the handle says which conversation is shown and what the capsule shows", async () => {
    mobil();
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    const ref = createRef<AiBarHandle>();
    await act(async () => rot.render(bar(lager, send, { ref })));
    expect(ref.current!.samtaleId()).toBe(lager.les().valgt);
    expect(ref.current!.kapsel()).toBeNull();
    await act(async () => lager.leggInn([jobbTilSamtale({ id: "j", sporsmal: "Jobb", turId: "m", status: "running", start: Date.now() })]));
    expect(ref.current!.kapsel()).toEqual({ tilstand: "jobber", antall: 1 });
    lager.avslutt();
  });

  it("a card in an answer that ended off screen can tell, and the mark survives a remount", async () => {
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    const sett: boolean[] = [];
    const renderData: RenderData = (_d, info) => { sett.push(info.ferdigUtenSyn); return <b className="kort">kort</b>; };
    lager.leggInn([{
      id: "c1", tittel: "Q", status: "ferdig", lest: false, start: 1,
      traad: { id: "c1", turer: [{ id: "m1", sporsmal: "Q", statuser: [], tekst: "x", data: [{ navn: "forslag", verdi: 1 }], tilstand: "ferdig", ferdigUtenSyn: true }] },
    }]);
    lager.apne("c1");
    await act(async () => rot.render(bar(lager, send, { renderData })));
    await act(async () => rot.unmount());
    rot = createRoot(vert);
    await act(async () => rot.render(bar(lager, send, { renderData })));
    expect(en(".kort")).not.toBeNull();
    expect(sett.every((x) => x === true)).toBe(true);
    expect(sett.length).toBeGreaterThan(0);
  });
});

describe("status pills, toast and capsule", () => {
  /** One start for all: the pills sort by it, and a clock that ticks between two jobs would change the order. */
  const jobber = (n: number, start = Date.now() - 12_000) => Array.from({ length: n }, (_, i) =>
    jobbTilSamtale({ id: `j${i}`, sporsmal: `Jobb nummer ${i}`, turId: `m${i}`, status: "running", start }));

  it("desktop: up to three pills, the rest fold into «+N», a press opens that conversation", async () => {
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await act(async () => lager.leggInn(jobber(5)));
    expect(alle(".cw-bar-statuspill")).toHaveLength(3);
    const flere = en<HTMLButtonElement>(".cw-bar-statuspill-flere")!;
    expect(flere.textContent).toBe("+2");
    await trykk(flere);
    expect(alle(".cw-bar-statuspill")).toHaveLength(5);
    await trykk(alle(".cw-bar-statuspill")[4]);
    expect(lager.les().valgt).toBe("j4");
    expect(en(".cw-bar-thread")!.textContent).toContain("Jobb nummer 4");
    lager.avslutt();
  });

  it("pills: running first, then the newest first, so the one that just finished is not folded into «+N»", async () => {
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    const naa = Date.now();
    const kjorer = (id: string, alder: number) =>
      jobbTilSamtale({ id, sporsmal: `Tittel ${id}`, turId: `m-${id}`, status: "running", start: naa - alder });
    const ferdig = (id: string, alder: number) => jobbTilSamtale({
      id, sporsmal: `Tittel ${id}`, turId: `m-${id}`, status: "done", tekst: "x", start: naa - alder, lest: false });
    await act(async () => lager.leggInn([
      kjorer("gammel", 90_000), ferdig("ferdig-ny", 1_000), kjorer("midt", 50_000), kjorer("ny", 10_000),
      ferdig("ferdig-gammel", 80_000),
    ]));
    const titler = () => alle(".cw-bar-statuspill").map((p) => p.getAttribute("title") ?? p.textContent ?? "");
    expect(titler().slice(0, 3).map((t) => t.match(/Tittel [\w-]+/)![0])).toEqual(["Tittel ny", "Tittel midt", "Tittel gammel"]);
    await trykk(en(".cw-bar-statuspill-flere")!);
    expect(titler().map((t) => t.match(/Tittel [\w-]+/)![0]))
      .toEqual(["Tittel ny", "Tittel midt", "Tittel gammel", "Tittel ferdig-ny", "Tittel ferdig-gammel"]);
    lager.avslutt();
  });

  it("a running pill has a dot, the title and a clock; a finished one a ✓ and no dot", async () => {
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await act(async () => lager.leggInn([...jobber(1),
      jobbTilSamtale({ id: "d", sporsmal: "Ferdig jobb", turId: "md", status: "done", start: 1, tekst: "x", lest: false })]));
    const [kjorer, ferdigPill] = alle(".cw-bar-statuspill");
    expect(kjorer!.querySelector(".cw-bar-dot")).not.toBeNull();
    expect(kjorer!.textContent).toMatch(/Jobb nummer 0\d:\d\d/);
    expect(ferdigPill!.querySelector(".cw-bar-dot")).toBeNull();
    expect(ferdigPill!.querySelector(".cw-bar-statuspill-ok")).not.toBeNull();
    lager.avslutt();
  });

  it("phone: «N jobber» when more than one runs", async () => {
    mobil();
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await act(async () => lager.leggInn(jobber(2)));
    expect(en(".cw-bar-capsule")!.textContent).toMatch(/^2 jobber/);
    lager.avslutt();
  });

  it("the toast «Ferdig: … Åpne» stands for 6 seconds, lives in a region that was there before", async () => {
    vi.useFakeTimers();
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    const region = en(".cw-bar-varsel")!;
    expect(region.getAttribute("role")).toBe("status");
    await skriv("Hva nå?");
    await act(async () => { lager.ny(); });
    await act(async () => { kanaler[0]!.push(ferdig); await vi.advanceTimersByTimeAsync(0); });
    expect(en(".cw-bar-varsel")).toBe(region);
    expect(region.textContent).toContain("Ferdig: Hva nå?");
    expect(region.querySelector("button")!.textContent).toBe("Åpne");
    await act(async () => { await vi.advanceTimersByTimeAsync(5900); });
    expect(region.textContent).toContain("Ferdig:");
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(region.textContent).toBe("");
    expect(lager.les().samtaler[0]!.lest).toBe(false);
    lager.avslutt();
  });

  it("«Åpne» in the toast shows the conversation, and a finish on screen gives no toast", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    await act(async () => rot.render(bar(lager, send)));
    await skriv("På skjermen");
    await act(async () => { kanaler[0]!.push(ferdig); });
    await tick();
    expect(en(".cw-bar-varsel")!.textContent).toBe("");
    const første = lager.les().valgt;
    await skriv("Bort");
    await act(async () => { lager.ny(); });
    await act(async () => { kanaler[1]!.push(ferdig); });
    await tick();
    await trykk(en(".cw-bar-varsel button"));
    expect(lager.les().valgt).toBe(første);
    expect(lager.les().samtaler[0]!.lest).toBe(true);
    lager.avslutt();
  });
});

describe("the hold marks survive every hand-in", () => {
  const ferdigJobb = (o: { lest?: boolean; nestenKommando?: boolean; tekst?: string } = {}) =>
    jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: o.tekst ?? "svar", ...o });
  const tur = (lager: SamtaleLager) => lager.les().samtaler[0]!.traad.turer[0]!;

  it("the same finished turn handed in twice keeps both marks", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([ferdigJobb({ lest: false, nestenKommando: true })]);
    expect([tur(lager).ferdigUtenSyn, tur(lager).nestenKommando]).toEqual([true, true]);
    lager.leggInn([ferdigJobb({ lest: false, tekst: "nyere" })]);
    expect(tur(lager).tekst).toBe("nyere");
    expect([tur(lager).ferdigUtenSyn, tur(lager).nestenKommando]).toEqual([true, true]);
  });

  it("a mark on the incoming turn is kept too: either side saying hold wins", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([ferdigJobb({ lest: true })]);
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    const med = ferdigJobb({ lest: true });
    lager.leggInn([{ ...med, traad: { ...med.traad, turer: [{ ...med.traad.turer[0]!, ferdigUtenSyn: true, nestenKommando: true }] } }]);
    lager.leggInn([ferdigJobb({ lest: true })]);
    expect([tur(lager).ferdigUtenSyn, tur(lager).nestenKommando]).toEqual([true, true]);
  });

  it("a finished turn handed in for the first time and not read is marked at once", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([ferdigJobb({ lest: false })]);
    expect([lager.les().samtaler[0]!.lest, tur(lager).ferdigUtenSyn]).toEqual([false, true]);
  });

  it("reading the conversation, or opening it, does not take the mark off", () => {
    const onLest = vi.fn();
    const lager = lagSamtaleLager({ onLest });
    lager.leggInn([ferdigJobb({ lest: false })]);
    lager.merkLest("c1");
    lager.apne("c1");
    lager.settSynlig("c1");
    expect(lager.les().samtaler[0]!.lest).toBe(true);
    expect(tur(lager).ferdigUtenSyn).toBe(true);
    lager.leggInn([ferdigJobb({})]);
    expect(tur(lager).ferdigUtenSyn).toBe(true);
  });

  it("an older copy, shorter than ours, loses neither the turns nor the marks", () => {
    const lager = lagSamtaleLager();
    const eldre = ferdigJobb({ lest: false, nestenKommando: true });
    const nytt = { ...eldre.traad.turer[0]!, id: "m2", sporsmal: "Q2" };
    lager.leggInn([{ ...eldre, traad: { ...eldre.traad, turer: [...eldre.traad.turer, nytt] } }]);
    lager.leggInn([eldre]);
    const turer = lager.les().samtaler[0]!.traad.turer;
    expect(turer.map((t) => t.id)).toEqual(["m1", "m2"]);
    expect(turer.map((t) => t.ferdigUtenSyn)).toEqual([true, true]);
  });

  it("an answer that ended on screen does not get the mark, also after a second hand-in", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.settSynlig("c1");
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.push(ferdig);
    await tick();
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    lager.leggInn([{ ...lager.les().samtaler[0]! }]);
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: tur(lager).id, status: "done", start: 1, lest: false })]);
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    expect(lager.les().samtaler[0]!.lest).toBe(true);
    lager.avslutt();
  });

  it("a retried turn is a new answer: the mark of the old one is not carried over, nestenKommando is", async () => {
    const { send } = lagSend();
    const lager = lagSamtaleLager();
    const fe = jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "failed", start: 1, lest: false, nestenKommando: true });
    lager.leggInn([fe]);
    lager.provIgjen("c1", "m1", { send, kontekst: K });
    expect([tur(lager).ferdigUtenSyn, tur(lager).nestenKommando]).toEqual([undefined, true]);
    lager.avslutt();
  });
});

describe("the hold rule fails closed", () => {
  const tur = (lager: SamtaleLager) => lager.les().samtaler[0]!.traad.turer[0]!;

  it("A: a turn the user stopped stays stopped when a late «done» comes, and gets no mark", () => {
    const onStopp = vi.fn();
    const lager = lagSamtaleLager({ onStopp });
    lager.settSynlig("c1"); // on screen: a stop that is seen is not held (off screen it is, see the review round)
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "running", start: 1 })]);
    lager.stopp("c1");
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "sent svar" })]);
    expect([tur(lager).tilstand, tur(lager).ferdigUtenSyn, tur(lager).tekst]).toEqual(["stoppet", undefined, "sent svar"]);
    expect(lager.les().samtaler[0]!.status).toBe("stoppet");
  });

  it("B: an ended turn we never saw, with `lest` not given, is held", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "x" })]);
    expect(tur(lager).ferdigUtenSyn).toBe(true);
    expect(lager.les().samtaler[0]!.lest).toBe(true);
  });

  it("an explicit `lest: true` lets it act, and never takes a mark off a later one", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "x", lest: true })]);
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    const lager2 = lagSamtaleLager();
    lager2.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "x" })]);
    lager2.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "x", lest: true })]);
    expect(lager2.les().samtaler[0]!.traad.turer[0]!.ferdigUtenSyn).toBe(true);
  });

  it("a poll that sees the answer end while its conversation is on screen does not hold it", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "running", start: 1 })]);
    lager.settSynlig("c1");
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "x" })]);
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "done", start: 1, tekst: "x", lest: false })]);
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
  });
});

describe("the hold rule asks about the content that was seen", () => {
  const tur = (lager: SamtaleLager) => lager.les().samtaler[0]!.traad.turer[0]!;
  const kort = (n: number) => [{ navn: "forslag", verdi: { rader: [n] } }];
  const jobb = (status: "running" | "done" | "stopped", data?: { navn: string; verdi: unknown }[], lest?: boolean) =>
    jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status, start: 1, tekst: "t", ...(data ? { data } : {}), ...(lest === undefined ? {} : { lest }) });

  it("the lost-connection path: on screen, network error, hidden, then the finished copy with a card is held", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.settSynlig("c1");
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.kast(new TypeError("network"));
    await tick();
    expect(tur(lager).tilstand).toBe("feil");
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    lager.settSynlig(null);
    const copy = jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: tur(lager).id, status: "done", start: 1, tekst: "svar", data: kort(1) });
    lager.leggInn([copy]);
    expect([tur(lager).tilstand, tur(lager).ferdigUtenSyn]).toEqual(["ferdig", true]);
    expect(tur(lager).data).toEqual(kort(1));
    lager.avslutt();
  });

  it("the same lost-connection path, with the copy arriving while the conversation is on screen, is not held", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.settSynlig("c1");
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.kast(new TypeError("network"));
    await tick();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: tur(lager).id, status: "done", start: 1, data: kort(1) })]);
    expect([tur(lager).tilstand, tur(lager).ferdigUtenSyn]).toEqual(["ferdig", undefined]);
    lager.avslutt();
  });

  it("stopped, then an ended copy: the state and our own cards stay, new cards do not come in", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobb("running")]);
    lager.stopp("c1");
    lager.leggInn([jobb("done", kort(1))]);
    expect([tur(lager).tilstand, tur(lager).data, tur(lager).tekst]).toEqual(["stoppet", [], "t"]);
  });

  it("an answer seen ending on screen: the same cards never mark it, other cards off screen do", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.settSynlig("c1");
    lager.sporr("c1", "Q", { send, kontekst: K });
    kanaler[0]!.push({ type: "data", navn: "forslag", verdi: { rader: [1] } });
    kanaler[0]!.push(ferdig);
    await tick();
    const id = tur(lager).id;
    const kopi = (data: { navn: string; verdi: unknown }[]) =>
      jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: id, status: "done", start: 1, data });
    lager.leggInn([kopi(kort(1))]);
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    lager.settSynlig(null);
    lager.leggInn([kopi(kort(1))]);
    expect(tur(lager).ferdigUtenSyn).toBeUndefined();
    lager.leggInn([kopi(kort(2))]);
    expect(tur(lager).ferdigUtenSyn).toBe(true);
    lager.avslutt();
  });

  it("a stream that writes after a stop or an error changes nothing", async () => {
    const { send, kanaler } = lagSend();
    const lager = lagSamtaleLager();
    lager.sporr("c1", "Q", { send, kontekst: K });
    lager.stopp("c1");
    kanaler[0]!.push({ type: "data", navn: "forslag", verdi: 1 });
    kanaler[0]!.push(ferdig);
    await tick();
    expect([tur(lager).tilstand, tur(lager).data]).toEqual(["stoppet", []]);
    lager.sporr("c2", "Q2", { send, kontekst: K });
    kanaler[1]!.push({ type: "feil", melding: "x" });
    kanaler[1]!.push({ type: "data", navn: "forslag", verdi: 1 });
    await tick();
    const c2 = lager.les().samtaler.find((s) => s.id === "c2")!.traad.turer[0]!;
    expect([c2.tilstand, c2.data]).toEqual(["feil", []]);
    lager.avslutt();
  });
});

describe("a stopped copy that carries parts is held", () => {
  const tur = (lager: SamtaleLager) => lager.les().samtaler[0]!.traad.turer[0]!;
  const kort = [{ navn: "forslag", verdi: { rader: [1] } }];
  const stoppetKopi = () =>
    jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "stopped", start: 1, tekst: "t", data: kort });

  it("from nothing: marked, parts in", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([stoppetKopi()]);
    expect([tur(lager).tilstand, tur(lager).ferdigUtenSyn, tur(lager).data]).toEqual(["stoppet", true, kort]);
  });

  it("from running, off screen: marked", () => {
    const lager = lagSamtaleLager();
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "running", start: 1 })]);
    lager.leggInn([stoppetKopi()]);
    expect([tur(lager).tilstand, tur(lager).ferdigUtenSyn]).toEqual(["stoppet", true]);
  });

  it("from stopped here: our own parts stay, nothing new comes in", () => {
    const lager = lagSamtaleLager();
    lager.settSynlig("c1"); // on screen: the stop is seen; the copy's parts are what must not come in
    lager.leggInn([jobbTilSamtale({ id: "c1", sporsmal: "Q", turId: "m1", status: "running", start: 1 })]);
    lager.stopp("c1");
    lager.leggInn([stoppetKopi()]);
    expect([tur(lager).tilstand, tur(lager).data, tur(lager).ferdigUtenSyn]).toEqual(["stoppet", [], undefined]);
  });
});
