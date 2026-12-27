// fraUiMeldingsDeler against UI message chunks produced by the real `ai` 6 and `ai` 7 (aliased devDependencies
// `ai6`, `ai7`): a mock model streams through streamText → toUIMessageStream → createUIMessageStream, as in an app.
import { describe, expect, it } from "vitest";
import * as ai6 from "ai6";
import * as test6 from "ai6/test";
import * as ai7 from "ai7";
import * as test7 from "ai7/test";
import { fraUiMeldingsDeler, type BarHendelse } from "../bar";

type Ai = typeof ai6;
type Del = Record<string, unknown>;
type Versjon = {
  navn: string; ai: Ai; strom: (deler: Del[]) => ReadableStream<Del>; Modell: typeof test6.MockLanguageModelV3;
};

const VERSJONER: Versjon[] = [
  { navn: "ai@6", ai: ai6, strom: test6.convertArrayToReadableStream, Modell: test6.MockLanguageModelV3 },
  {
    navn: "ai@7", ai: ai7 as unknown as Ai, strom: test7.convertArrayToReadableStream,
    Modell: test7.MockLanguageModelV4 as unknown as typeof test6.MockLanguageModelV3,
  },
];

const bruk = {
  inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 2, text: 2, reasoning: 0 },
};
const slutt = (unified: string) => ({ type: "finish", finishReason: { unified, raw: unified }, usage: bruk });

/** Step 1 calls a tool, step 2 answers in text. */
const VERKTOY_OG_SVAR: Del[][] = [
  [
    { type: "stream-start", warnings: [] },
    { type: "tool-input-start", id: "k1", toolName: "finnOppgave" },
    { type: "tool-input-delta", id: "k1", delta: '{"q":"x"}' },
    { type: "tool-input-end", id: "k1" },
    { type: "tool-call", toolCallId: "k1", toolName: "finnOppgave", input: '{"q":"x"}' },
    slutt("tool-calls"),
  ],
  [
    { type: "stream-start", warnings: [] },
    { type: "text-start", id: "t1" },
    { type: "text-delta", id: "t1", delta: "Fant " },
    { type: "text-delta", id: "t1", delta: "TSK-1." },
    { type: "text-end", id: "t1" },
    slutt("stop"),
  ],
];

const FEILER: Del[][] = [[
  { type: "stream-start", warnings: [] },
  { type: "text-start", id: "t1" },
  { type: "text-delta", id: "t1", delta: "Et" },
  { type: "error", error: new Error("overbelastet") },
]];

/** The chunks an app on this `ai` version would parse off the wire, for a model that streams `steg`. */
async function delerFra(v: Versjon, steg: Del[][], signal?: AbortSignal): Promise<Del[]> {
  let n = 0;
  const modell = new v.Modell({ doStream: async () => ({ stream: v.strom(steg[n++] ?? []) }) } as never);
  const verktoy = v.ai.tool({
    inputSchema: v.ai.jsonSchema<{ q?: string }>({ type: "object", properties: { q: { type: "string" } } }),
    execute: async () => ({ ok: true }),
  });
  const strom = v.ai.createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: "data-kilde", data: { ref: "TSK-1" } });
      const svar = v.ai.streamText({
        model: modell, prompt: "finn TSK-1", stopWhen: v.ai.stepCountIs(3), tools: { finnOppgave: verktoy },
        ...(signal ? { abortSignal: signal } : {}),
      });
      writer.merge(svar.toUIMessageStream({ generateMessageId: () => "svar-1", onError: () => "Modellen feilet" }));
    },
  });
  const ut: Del[] = [];
  for await (const del of strom as unknown as AsyncIterable<Del>) ut.push(del);
  return ut;
}

async function bar(deler: Del[], signal?: AbortSignal): Promise<BarHendelse[]> {
  const ut: BarHendelse[] = [];
  const valg = { verktoyStatus: (n: string) => `Kjører ${n} …`, ...(signal ? { signal } : {}) };
  for await (const h of fraUiMeldingsDeler(deler, valg)) ut.push(h);
  return ut;
}

describe("fraUiMeldingsDeler on chunks from real ai@6 and ai@7", () => {
  it("both versions produce chunks (sanity: the aliases really are 6 and 7)", async () => {
    const a = await import("ai6/package.json", { with: { type: "json" } });
    const b = await import("ai7/package.json", { with: { type: "json" } });
    expect(a.default.version).toMatch(/^6\./);
    expect(b.default.version).toMatch(/^7\./);
  });

  it("a tool step and a text answer map to the same BarHendelse list", async () => {
    const forventet: BarHendelse[] = [
      { type: "data", navn: "kilde", verdi: { ref: "TSK-1" } },
      { type: "status", tekst: "Kjører finnOppgave …" },
      { type: "tekst", delta: "Fant " },
      { type: "tekst", delta: "TSK-1." },
      { type: "ferdig", id: "svar-1" },
    ];
    for (const v of VERSJONER) {
      expect(await bar(await delerFra(v, VERKTOY_OG_SVAR)), v.navn).toEqual(forventet);
    }
  });

  it("a model error maps to one feil, after the text so far", async () => {
    for (const v of VERSJONER) {
      const ut = await bar(await delerFra(v, FEILER));
      expect(ut.at(-1), v.navn).toEqual({ type: "feil", melding: "Modellen feilet" });
      expect(ut.filter((h) => h.type === "feil" || h.type === "ferdig"), v.navn).toHaveLength(1);
    }
  });

  it("an aborted run ends without feil", async () => {
    for (const v of VERSJONER) {
      const styring = new AbortController();
      styring.abort();
      const ut = await bar(await delerFra(v, VERKTOY_OG_SVAR, styring.signal), styring.signal);
      expect(ut.filter((h) => h.type === "feil" || h.type === "ferdig"), v.navn).toEqual([]);
    }
  });

  it("reset-step (ai@7) replaces the text of the step with erstatt", async () => {
    const deler = [
      { type: "start-step" }, { type: "text-delta", id: "a", delta: "Hei. " }, { type: "finish-step" },
      { type: "start-step" }, { type: "text-delta", id: "b", delta: "Feil spor" }, { type: "reset-step" },
      { type: "text-delta", id: "c", delta: "Riktig." }, { type: "finish" },
    ];
    expect(await bar(deler)).toEqual([
      { type: "tekst", delta: "Hei. " }, { type: "tekst", delta: "Feil spor" },
      { type: "erstatt", tekst: "Hei. " }, { type: "tekst", delta: "Riktig." }, { type: "ferdig" },
    ]);
  });

  it("unknown chunks are skipped, a source without finish ends in one retryable feil", async () => {
    const ut = await bar([{ type: "noe-nytt", x: 1 }, 42 as unknown as Del, null as unknown as Del, { type: "text-delta", delta: "Hei" }]);
    expect(ut).toEqual([
      { type: "tekst", delta: "Hei" },
      { type: "feil", melding: "Svaret stoppet før det var ferdig.", kanProvesIgjen: true },
    ]);
  });

  it("a thrown error never reaches the feil text by default; feilTekst chooses what to show", async () => {
    async function* kaster() {
      yield { type: "text-delta", delta: "Hei" };
      throw new Error("secret: sk-ant-api03 at provider.internal:443");
    }
    const standard: BarHendelse[] = [];
    for await (const h of fraUiMeldingsDeler(kaster())) standard.push(h);
    const generisk = "Svaret stoppet før det var ferdig.";
    expect(standard.at(-1)).toEqual({ type: "feil", melding: generisk, kanProvesIgjen: true });
    expect(JSON.stringify(standard)).not.toContain("secret");

    const egen: BarHendelse[] = [];
    for await (const h of fraUiMeldingsDeler(kaster(), { feilTekst: () => "Modellen svarte ikke." })) egen.push(h);
    expect(egen.at(-1)).toEqual({ type: "feil", melding: "Modellen svarte ikke.", kanProvesIgjen: true });
  });

  it("with the signal already aborted, an error or finish chunk yields neither feil nor ferdig", async () => {
    const styring = new AbortController();
    styring.abort();
    for (const del of [{ type: "error", errorText: "aborted" }, { type: "finish" }]) {
      const ut: BarHendelse[] = [];
      for await (const h of fraUiMeldingsDeler([del], { signal: styring.signal })) ut.push(h);
      expect(ut, del.type).toEqual([]);
    }
  });

  it("a source that rejects with an AbortError ends quietly, also without a signal option", async () => {
    async function* avbryter() {
      yield { type: "text-delta", delta: "Hei" };
      throw Object.assign(new Error("The operation was aborted."), { name: "AbortError" });
    }
    const ut: BarHendelse[] = [];
    for await (const h of fraUiMeldingsDeler(avbryter())) ut.push(h);
    expect(ut).toEqual([{ type: "tekst", delta: "Hei" }]);
  });
});
