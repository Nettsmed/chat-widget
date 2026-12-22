// A turn that reached the model is counted once, also when the visitor closes the chat halfway: the tokens are spent.
import { beforeEach, expect, it, vi } from "vitest";
import { tool } from "ai";
import { z } from "zod";
import { MockLanguageModelV3, simulateReadableStream } from "ai/test";

const m = vi.hoisted(() => ({
  recordUsage: vi.fn(), logMessage: vi.fn(), sendGenerationEvent: vi.fn(), model: null as unknown,
}));
vi.mock("../server/model", () => ({ resolveChatModel: () => m.model }));
vi.mock("../server/spendcap", () => ({ checkSpendCap: async () => true, recordUsage: m.recordUsage }));
vi.mock("../server/turso", () => ({ logMessage: m.logMessage }));
vi.mock("../server/posthog", () => ({ sendGenerationEvent: m.sendGenerationEvent }));
import { createChatHandler } from "../server/chatHandler";

const usage = { inputTokens: { total: 1000 }, outputTokens: { total: 500 } };
beforeEach(() => {
  m.recordUsage.mockReset();
  m.logMessage.mockReset();
  m.sendGenerationEvent.mockReset();
  const delta = { type: "text-delta", id: "a", delta: "x " };
  const chunks = [{ type: "text-start", id: "a" }, ...Array(40).fill(delta), { type: "text-end", id: "a" },
    { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage }];
  m.model = new MockLanguageModelV3({
    doStream: async () => ({ stream: simulateReadableStream({ chunks, chunkDelayInMs: 5 }) }) as never,
  });
});

const checkAnswer = vi.fn();
async function spor(ekstra: Partial<Parameters<typeof createChatHandler>[0]>) {
  checkAnswer.mockReset();
  const handler = createChatHandler({
    model: "stub", buildSystemPrompt: () => "s", getTools: () => ({}), errorMessage: "e", checkAnswer,
    spendCap: { tenantKey: "t", dailyTokens: 1_000_000 }, posthog: { apiKey: "phc" }, ...ekstra,
  });
  const messages = [{ id: "1", role: "user", parts: [{ type: "text", text: "hi" }] }];
  return handler(new Request("https://x", { method: "POST", body: JSON.stringify({ messages }) }));
}

/** Everything that hangs on the end of a turn, once each. */
async function altEnGang() {
  await vi.waitFor(() => expect(m.recordUsage).toHaveBeenCalledTimes(1), { timeout: 2000 });
  await new Promise((r) => setTimeout(r, 50));
  expect(m.recordUsage).toHaveBeenCalledTimes(1);
  expect(m.recordUsage.mock.calls[0]![1]).toBe(1500);
  expect(m.sendGenerationEvent).toHaveBeenCalledTimes(1);
  expect(checkAnswer).toHaveBeenCalledTimes(1);
  expect(m.logMessage.mock.calls.filter(([l]) => (l as { role: string }).role === "assistant")).toHaveLength(1);
}

const varianter: [string, Partial<Parameters<typeof createChatHandler>[0]>][] = [
  ["without afterTurn", {}], ["with afterTurn", { afterTurn: () => {} }],
];

it.each(varianter)("counts the turn when the visitor closes the chat mid-answer, %s", async (_navn, ekstra) => {
  const leser = (await spor(ekstra)).body!.getReader();
  await leser.read();
  await leser.cancel();
  await altEnGang();
});

it.each(varianter)("counts a fully read answer exactly once, %s", async (_navn, ekstra) => {
  const tekst = await (await spor(ekstra)).text();
  expect(tekst).toContain('"type":"finish"');
  await altEnGang();
});

it("counts what the first step used when the next one fails", async () => {
  let n = 0;
  const kall = [{ type: "tool-call", toolCallId: "k", toolName: "sok", input: "{}" },
    { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_use" }, usage }];
  m.model = new MockLanguageModelV3({
    doStream: async () => {
      if (n++ > 0) throw new Error("529");
      return { stream: simulateReadableStream({ chunks: kall }) } as never;
    },
  });
  const feil = vi.spyOn(console, "error").mockImplementation(() => {});
  const sok = tool({ inputSchema: z.object({}), execute: async () => "x" });
  await (await spor({ getTools: () => ({ sok }), stepCount: 3 })).text();
  await vi.waitFor(() => expect(m.recordUsage).toHaveBeenCalledTimes(1), { timeout: 2000 });
  expect(m.recordUsage.mock.calls[0]![1]).toBe(1500);
  feil.mockRestore();
}, 30_000);
