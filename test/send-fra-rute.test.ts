// `sendFraRute` against the package's real `createChatHandler`, with a mock model: what one side writes the other reads.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV3, simulateReadableStream } from "ai/test";
import { tool } from "ai";
import { z } from "zod";

const m = vi.hoisted(() => ({ model: null as unknown, sett: [] as unknown[] }));
vi.mock("../server/model", () => ({ resolveChatModel: () => m.model }));
vi.mock("../server/turso", () => ({ logMessage: vi.fn() }));
import { createChatHandler } from "../server/chatHandler";
import { nullstillTellere } from "../server/teller";
import { innenfor, STANDARD_GRENSER } from "../kjerne/rute";
import { lagSamtaleLager, lesSse, sendFraRute, type BarHendelse, type BarMelding, type RuteValg } from "../kjerne";

const bruk = { inputTokens: { total: 10 }, outputTokens: { total: 5 } };
const tekst = (id: string, ...biter: string[]) =>
  [{ type: "text-start", id }, ...biter.map((delta) => ({ type: "text-delta", id, delta })), { type: "text-end", id }];
const slutt = (unified: string) => ({ type: "finish", finishReason: { unified, raw: unified }, usage: bruk });
const strom = (chunks: unknown[], pause = 0) =>
  ({ stream: simulateReadableStream({ chunks, chunkDelayInMs: pause }) }) as never;
function modell(...svar: unknown[][]) {
  let n = 0;
  m.model = new MockLanguageModelV3({ doStream: async (o) => { m.sett.push(o.prompt); return strom(svar[Math.min(n++, svar.length - 1)]!); } });
}

type Oppsett = Partial<Parameters<typeof createChatHandler>[0]>;
const lagRute = (o: Oppsett = {}) => createChatHandler({
  model: "stub", buildSystemPrompt: () => "s", getTools: () => ({}), errorMessage: "Serveren sier: prøv igjen.",
  rateLimit: { limit: 1000, prefix: `t${Math.random()}` }, ...o,
});
const TEKSTER = { forMange: "FOR MANGE", feil: "FEIL", brutt: "BRUTT", avkortet: "AVKORTET" };
const kobling = (rute: (r: Request) => Promise<Response>, o: Partial<RuteValg<null>> = {}) => sendFraRute<null>({
  url: "https://x/api/chat", tekster: TEKSTER,
  fetch: (async (url, init) => rute(new Request(url as string, init as RequestInit))) as typeof fetch, ...o,
});
async function samle(send: ReturnType<typeof kobling>, sporsmal = "Hei", historikk: BarMelding[] = [], signal = new AbortController().signal) {
  const ut: BarHendelse[] = [];
  for await (const h of send({ tekst: sporsmal, historikk }, null, signal)) ut.push(h);
  return ut;
}
const lest = (ut: BarHendelse[]) => ut.map((h) => (h.type === "tekst" ? h.delta : "")).join("");

beforeEach(() => { nullstillTellere(); m.sett = []; });

describe("sendFraRute and createChatHandler", () => {
  it("an answer comes in pieces and ends in one ferdig", async () => {
    modell([...tekst("a", "Hei ", "på ", "deg."), slutt("stop")]);
    const ut = await samle(kobling(lagRute()));
    expect(lest(ut)).toBe("Hei på deg.");
    expect(ut.filter((h) => h.type === "ferdig" || h.type === "feil")).toHaveLength(1);
    expect(ut.at(-1)!.type).toBe("ferdig");
  });

  it("a tool's own name is never shown; a text for it is, and the text after it is a new paragraph", async () => {
    const steg = [[...tekst("a", "Ser etter."), { type: "tool-input-start", id: "k", toolName: "search_site" },
      { type: "tool-input-end", id: "k" }, { type: "tool-call", toolCallId: "k", toolName: "search_site", input: "{}" }, slutt("tool-calls")],
    [...tekst("b", "Fant det."), slutt("stop")]];
    const getTools = () => ({ search_site: tool({ inputSchema: z.object({}), execute: async () => "x" }) });
    modell(...steg);
    const uten = await samle(kobling(lagRute({ getTools })));
    expect(uten.filter((h) => h.type === "status")).toEqual([]);
    expect(lest(uten)).toBe("Ser etter.\n\nFant det.");
    modell(...steg);
    const med = await samle(kobling(lagRute({ getTools }), { verktoyStatus: () => "Søker" }));
    expect(med.filter((h) => h.type === "status")).toEqual([{ type: "status", tekst: "Søker" }]);
  });

  it("a data part can be a status line", async () => {
    modell([...tekst("a", "x"), slutt("stop")]);
    const rute = lagRute({ afterTurn: ({ writer }) => writer.write({ type: "data-rute", data: { route: "søk" } }) });
    const ut = await samle(kobling(rute, { dataStatus: (navn) => (navn === "rute" ? "Søker på siden" : undefined) }));
    expect(ut).toContainEqual({ type: "status", tekst: "Søker på siden" });
    expect(ut.some((h) => h.type === "data")).toBe(false);
  });

  it("an error on the server is told in the format's words: the server has one text, in one language", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.model = new MockLanguageModelV3({ doStream: async () => { throw new Error("secret sk-ant at host:443"); } });
    const ut = await samle(kobling(lagRute()));
    expect(ut).toEqual([{ type: "feil", melding: "FEIL" }]);
  });

  it("an answer cut at the length limit is not taken for a whole one", async () => {
    modell([...tekst("a", "Prisen er fra"), slutt("length")]);
    const ut = await samle(kobling(lagRute({ maxOutputTokens: 5 })));
    expect(lest(ut)).toBe("Prisen er fra");
    expect(ut.at(-1)).toEqual({ type: "feil", melding: "AVKORTET", kanProvesIgjen: false });
  });

  it.each([["a filter", "content-filter"], ["an unknown reason", "other"], ["an error", "error"]])(
    "an answer that ended for %s is not taken for a whole one either, and can be asked again", async (_n, grunn) => {
      modell([...tekst("a", "Prisen er fra"), slutt(grunn)]);
      const ut = await samle(kobling(lagRute()));
      expect(lest(ut)).toBe("Prisen er fra");
      expect(ut.at(-1)).toEqual({ type: "feil", melding: "BRUTT", kanProvesIgjen: true });
    });

  it("nor is one from a model whose stream ended without a finish", async () => {
    modell(tekst("a", "Prisen er fra"));
    expect((await samle(kobling(lagRute()))).at(-1)).toEqual({ type: "feil", melding: "BRUTT", kanProvesIgjen: true });
  });

  it("a model that only calls tools to the step limit says so, and leaves nothing empty for the next question", async () => {
    const kall = [{ type: "tool-call", toolCallId: "k", toolName: "sok", input: "{}" }, slutt("tool-calls")];
    const getTools = () => ({ sok: tool({ inputSchema: z.object({}), execute: async () => "x" }) });
    modell(kall);
    expect(await samle(kobling(lagRute({ getTools, stepCount: 2 })))).toEqual([{ type: "feil", melding: "BRUTT", kanProvesIgjen: true }]);
    m.sett = [];
    modell([...tekst("a", "x"), slutt("stop")]);
    await samle(kobling(lagRute()), "To", [{ rolle: "bruker", tekst: "En" }, { rolle: "assistent", tekst: " " }]);
    const roller = (m.sett[0] as { role: string; content: unknown }[]).filter((x) => x.role !== "system");
    expect(roller.some((x) => x.role === "assistant" || (x.content as unknown[]).length === 0)).toBe(false);
  });

  it("an answer that is done without a word is an error, not an empty space", async () => {
    modell([slutt("stop")]);
    expect(await samle(kobling(lagRute()))).toEqual([{ type: "feil", melding: "FEIL", kanProvesIgjen: true }]);
  });

  it("every question has an id of its own, as the log is keyed by it", async () => {
    modell([...tekst("a", "x"), slutt("stop")]);
    const ider: string[] = [];
    const rute = async (r: Request) => {
      ider.push(((await r.json()) as { messages: { id: string }[] }).messages.at(-1)!.id);
      return new Response(null, { status: 500 });
    };
    for (let i = 0; i < 3; i += 1) await samle(kobling(rute), "Hei");
    expect(new Set(ider).size).toBe(3);
  });

  it("a question the server refuses as too long cannot be tried again as it is", async () => {
    modell([...tekst("a", "x"), slutt("stop")]);
    expect(await samle(kobling(lagRute()), "x".repeat(4500))).toEqual([{ type: "feil", melding: "FEIL", kanProvesIgjen: false }]);
  });

  it("a long answer is never cut in the middle of an emoji", () => {
    const [, svar] = innenfor([{ rolle: "bruker", tekst: "a" }, { rolle: "assistent", tekst: `${"x".repeat(3999)}😀` }], "b", STANDARD_GRENSER);
    expect(svar!.tekst).toBe("x".repeat(3999));
  });

  it("a cap and a limit that is met say so", async () => {
    modell([...tekst("a", "x"), slutt("stop")]);
    const rute = lagRute({ rateLimit: { limit: 1, prefix: "en" } });
    await samle(kobling(rute));
    expect(await samle(kobling(rute))).toEqual([{ type: "feil", melding: "FOR MANGE", kanProvesIgjen: true }]);
    // The server answers a spent cap, and an answer cut before its first word, with its own text as if it were one.
    for (const o of [{ visitorCap: { tenantKey: "t", ipTokens: 0 } }, { spendCap: { tenantKey: "t", dailyTokens: 0 } }]) {
      expect(await samle(kobling(lagRute(o)))).toEqual([{ type: "feil", melding: "FEIL" }]);
    }
    modell([slutt("length")]);
    for (const o of [{ maxOutputTokens: 5 }, { maxOutputTokens: 5, afterTurn: () => {} }]) {
      expect(await samle(kobling(lagRute(o)))).toEqual([{ type: "feil", melding: "FEIL" }]);
    }
  });
});

describe("sendFraRute alone", () => {
  const sse = (...linjer: string[]) => async () =>
    new Response(new Blob(linjer).stream(), { headers: { "Content-Type": "text/event-stream" } });

  it("a connection that drops halfway ends in feil, with the text so far", async () => {
    const ut = await samle(kobling(sse('data: {"type":"text-start","id":"a"}\n\n', 'data: {"type":"text-delta","id":"a","delta":"Halvt"}\n\n')));
    expect(lest(ut)).toBe("Halvt");
    expect(ut.at(-1)).toEqual({ type: "feil", melding: "BRUTT", kanProvesIgjen: true });
  });

  it.each([["down", async () => { throw new TypeError("fetch failed"); }], ["500", async () => new Response("stack trace", { status: 500 })],
    ["a page instead of a stream", async () => new Response("<html>", { headers: { "Content-Type": "text/html" } })]])(
    "a route that is %s gives the format's text and nothing of the server's", async (_n, rute) => {
      expect(await samle(kobling(rute as () => Promise<Response>))).toEqual([{ type: "feil", melding: "FEIL", kanProvesIgjen: true }]);
    });

  it("an error halfway keeps the text and says the answer stopped", async () => {
    const ut = await samle(kobling(sse('data: {"type":"text-delta","id":"a","delta":"Halvt"}\n\n', 'data: {"type":"error","errorText":"SECRET"}\n\n')));
    expect(lest(ut)).toBe("Halvt");
    expect(ut.at(-1)).toEqual({ type: "feil", melding: "BRUTT" });
  });

  it("never sends the page's query along as the referrer", async () => {
    const hent = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 500 }));
    await samle(sendFraRute<null>({ url: "/x", tekster: TEKSTER, fetch: hent as unknown as typeof fetch }));
    expect(hent.mock.calls[0]![1].referrerPolicy).toBe("strict-origin");
  });

  it("Stopp ends it quietly, before the answer and in the middle of it, and keeps the text", async () => {
    const foer = new AbortController();
    foer.abort();
    expect(await samle(kobling(async (r) => { r.signal.throwIfAborted(); return new Response(); }), "Hei", [], foer.signal)).toEqual([]);

    const rute = async () => new Response(new ReadableStream({
      start: (k) => k.enqueue(new TextEncoder().encode('data: {"type":"text-delta","id":"a","delta":"En"}\n\n')),
    }), { headers: { "Content-Type": "text/event-stream" } });
    const lager = lagSamtaleLager();
    const id = lager.les().valgt;
    lager.sporr(id, "Hei", { send: kobling(rute), kontekst: null });
    await vi.waitFor(() => expect(lager.traad(id).turer[0]!.tekst).toBe("En"));
    lager.stopp(id);
    expect(lager.traad(id).turer[0]).toMatchObject({ tekst: "En", tilstand: "stoppet" });
    expect(lager.les().samtaler[0]!.status).toBe("stoppet");
  });

  it("a long conversation is trimmed to what the server takes, question last and a question first", async () => {
    let kropp: { messages: { role: string; parts: { text: string }[] }[]; sessionId: string; pageUrl: string } | undefined;
    const rute = async (r: Request) => { kropp = await r.json() as typeof kropp; return new Response("", { status: 500 }); };
    const historikk: BarMelding[] = Array.from({ length: 60 }, (_, i) => (
      { rolle: i % 2 ? "assistent" : "bruker", tekst: i === 59 ? "x".repeat(9000) : `melding ${i}` }));
    await samle(kobling(rute, { oktId: () => "s1", felter: () => ({ pageUrl: "https://x/en" }) }), "Sist", historikk);
    const mld = kropp!.messages;
    expect(mld.length).toBeLessThanOrEqual(30);
    expect(mld[0]!.role).toBe("user");
    expect(mld.at(-1)).toMatchObject({ role: "user", parts: [{ text: "Sist" }] });
    expect(mld.at(-2)!.parts[0]!.text).toHaveLength(4000);
    expect(mld.reduce((n, x) => n + x.parts[0]!.text.length, 0)).toBeLessThanOrEqual(16_000);
    expect(kropp).toMatchObject({ sessionId: "s1", pageUrl: "https://x/en" });
  });

  it("the trimmed conversation is one the real handler takes", async () => {
    modell([...tekst("a", "ok"), slutt("stop")]);
    const historikk: BarMelding[] = Array.from({ length: 80 }, (_, i) => ({ rolle: i % 2 ? "assistent" : "bruker", tekst: "y".repeat(5000) }));
    expect((await samle(kobling(lagRute()), "Sist", historikk)).at(-1)!.type).toBe("ferdig");
  });
});

it("lesSse puts split lines and split letters together, and skips what is not JSON", async () => {
  const b = new TextEncoder().encode('data: {"a":"æøå"}\r\n\r\n: ping\ndata: nei\ndata: [DONE]\ndata: {"b":1}');
  const biter = Array.from(b, (x) => Uint8Array.of(x));
  const ut: unknown[] = [];
  for await (const x of lesSse(biter)) ut.push(x);
  expect(ut).toEqual([{ a: "æøå" }, { b: 1 }]);
});
