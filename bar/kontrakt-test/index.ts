// `@nettsmed/chat-widget/bar/kontrakt-test`: the bar contract as vitest tests, for the apps' own runs.
//
//   // test/bar.test.ts
//   import { barKontrakt, barTokens } from "@nettsmed/chat-widget/bar/kontrakt-test";
//   barKontrakt({ tolkKommando, send, kontekst: () => testKontekst, eksempler: { ... } });
//   barTokens(["app/globals.css"]);
//
// Test-only: runs under vitest in Node. Paths are relative to the working directory (the repo root).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { erBarHendelse, erSlutt } from "../../kjerne/strom";
import { BAR_TOKENS } from "../../klosser/tokens";
import type { BarHendelse, BarUtsending, KontekstElement, Send } from "../../kjerne/types";
import type { TolkKommando, Tolking } from "../types";
import { definerteTokens } from "./css";

export { cssBrudd, definerteTokens } from "./css";

export type BarKontraktOppsett<K> = {
  tolkKommando: TolkKommando<K>;
  send: Send<K>;
  /** A fresh context per call; the bar passes it through and never reads it. */
  kontekst: () => K;
  eksempler: {
    /** Texts and the reading each must give. Cover all four `slag` the app uses. */
    tolk: { tekst: string; slag: Tolking["slag"]; kontekstListe?: readonly KontekstElement[] }[];
    /** Messages for `send`. Each must stream to exactly one end event. */
    send: BarUtsending[];
  };
  /** Something that changes when the app writes (a counter, a row count). Must not change in `tolkKommando`. */
  bivirkninger?: () => unknown;
  /** Max milliseconds a stream may take to end after abort. Default 2000. */
  abortFrist?: number;
};

const SLAG: readonly Tolking["slag"][] = ["tom", "grep", "feil", "ai"];

/** A reading with functions replaced, so two readings of the same text compare equal. */
const form = (t: Tolking) => JSON.parse(JSON.stringify(t, (_k, v: unknown) => (typeof v === "function" ? "ƒ" : v)));

async function samle(strom: AsyncIterable<BarHendelse>, maks = 10_000): Promise<unknown[]> {
  const ut: unknown[] = [];
  for await (const h of strom) {
    ut.push(h);
    if (ut.length >= maks) break;
  }
  return ut;
}

const slutter = (ut: unknown[]) => ut.filter((h) => erBarHendelse(h) && erSlutt(h));

function tolkTester<K>(o: BarKontraktOppsett<K>): void {
  it("tolkKommando gives the expected reading, the same twice, and writes nothing", () => {
    expect(o.eksempler.tolk.length, "give at least one tolk example").toBeGreaterThan(0);
    for (const { tekst, slag, kontekstListe } of o.eksempler.tolk) {
      const for1 = o.bivirkninger?.();
      // As the bar calls it: a third argument only when the app has a list.
      const les = () => (kontekstListe
        ? o.tolkKommando(tekst, o.kontekst(), kontekstListe) : o.tolkKommando(tekst, o.kontekst()));
      const a = les();
      const b = les();
      expect(SLAG, `«${tekst}»: unknown slag`).toContain(a.slag);
      expect(a.slag, `«${tekst}»`).toBe(slag);
      expect(form(b), `«${tekst}»: not pure`).toEqual(form(a));
      expect(o.bivirkninger?.(), `«${tekst}»: tolkKommando wrote (ran kjor?)`).toEqual(for1);
    }
  });
}

function sendTester<K>(o: BarKontraktOppsett<K>): void {
  it("send: every stream ends with exactly one ferdig or feil, and it comes last", async () => {
    expect(o.eksempler.send.length, "give at least one send example").toBeGreaterThan(0);
    for (const melding of o.eksempler.send) {
      const ut = await samle(o.send(melding, o.kontekst(), new AbortController().signal));
      expect(slutter(ut), `«${melding.tekst}»: end events`).toHaveLength(1);
      expect(slutter(ut)[0], `«${melding.tekst}»: the end event is not last`).toBe(ut.at(-1));
    }
  });

  it("send: abort ends the stream without feil", async () => {
    for (const melding of o.eksempler.send) {
      const ut = await avbrutt(o, melding);
      expect(ut.filter((h) => erBarHendelse(h) && h.type === "feil"), `«${melding.tekst}»`).toEqual([]);
    }
  });
}

/** Runs `send` and aborts after the first event (or after 20 ms without one). Resolves with what came. */
async function avbrutt<K>(o: BarKontraktOppsett<K>, melding: BarUtsending): Promise<unknown[]> {
  const styring = new AbortController();
  const ut: unknown[] = [];
  const reserve = setTimeout(() => styring.abort(), 20);
  let frist: ReturnType<typeof setTimeout> | undefined;
  const lop = (async () => {
    for await (const h of o.send(melding, o.kontekst(), styring.signal)) {
      ut.push(h);
      styring.abort();
    }
  })().catch((e: unknown) => {
    // A rejected AbortError is a quiet stop too; any other error is a broken stream.
    if (!(e instanceof Error && e.name === "AbortError")) throw e;
  });
  const tidsfrist = new Promise<never>((_, nei) => {
    frist = setTimeout(() => nei(new Error("the stream did not end after abort")), o.abortFrist ?? 2000);
  });
  try {
    await Promise.race([lop, tidsfrist]);
  } finally {
    clearTimeout(reserve);
    clearTimeout(frist);
  }
  return ut;
}

/** Registers the contract tests on the app's own `tolkKommando` and `send`. Call once per app. */
export function barKontrakt<K>(oppsett: BarKontraktOppsett<K>): void {
  describe("bar contract (@nettsmed/chat-widget/bar)", () => {
    tolkTester(oppsett);
    sendTester(oppsett);
  });
}

/** Registers a test that the app's CSS files together define every token in the bar's list. */
export function barTokens(cssFiler: string[]): void {
  describe("bar tokens (@nettsmed/chat-widget/bar)", () => {
    it("the app defines every bar token", () => {
      const definert = new Set(cssFiler.flatMap((f) => [...definerteTokens(readFileSync(f, "utf8"))]));
      expect(BAR_TOKENS.filter((t) => !definert.has(t))).toEqual([]);
    });
  });
}
