// Token caps for one visitor, through the real handler: the session id comes from the browser, so only the IP cap
// stops someone who sends a new one every time.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV3, simulateReadableStream } from "ai/test";

const m = vi.hoisted(() => ({ model: null as unknown, kall: 0 }));
vi.mock("../server/model", () => ({ resolveChatModel: () => m.model }));
vi.mock("../server/turso", () => ({ logMessage: vi.fn() }));
import { createChatHandler } from "../server/chatHandler";
import { nullstillTellere } from "../server/teller";
import { checkVisitorCap, recordVisitorUsage } from "../server/visitorcap";

/** Every answer costs 100 tokens. */
beforeEach(() => {
  nullstillTellere();
  m.kall = 0;
  const chunks = [{ type: "text-start", id: "a" }, { type: "text-delta", id: "a", delta: "svar" }, { type: "text-end", id: "a" },
    { type: "finish", finishReason: { unified: "stop", raw: "stop" },
      usage: { inputTokens: { total: 60 }, outputTokens: { total: 40 } } }];
  m.model = new MockLanguageModelV3({
    doStream: async () => { m.kall += 1; return { stream: simulateReadableStream({ chunks }) } as never; },
  });
});

const lag = (visitorCap: Parameters<typeof createChatHandler>[0]["visitorCap"]) => createChatHandler({
  model: "stub", buildSystemPrompt: () => "s", getTools: () => ({}), errorMessage: "Prøv igjen senere.",
  rateLimit: { limit: 1000 }, ...(visitorCap ? { visitorCap } : {}),
});
async function spor(handler: ReturnType<typeof lag>, ip: string, sessionId?: unknown) {
  const messages = [{ id: "1", role: "user", parts: [{ type: "text", text: "hei" }] }];
  const res = await handler(new Request("https://x", {
    method: "POST", headers: { "x-real-ip": ip }, body: JSON.stringify({ messages, sessionId }),
  }));
  const tekst = await res.text();
  await new Promise((r) => setTimeout(r, 5));
  return tekst.includes("Prøv igjen senere.") ? "stoppet" : "svar";
}

describe("visitorCap", () => {
  it("stops a session that has used its tokens, without calling the model", async () => {
    const h = lag({ tenantKey: "t", sessionTokens: 200, ipTokens: 10_000 });
    expect([await spor(h, "1.1.1.1", "s1"), await spor(h, "1.1.1.1", "s1")]).toEqual(["svar", "svar"]);
    expect(await spor(h, "1.1.1.1", "s1")).toBe("stoppet");
    expect(m.kall).toBe(2);
    expect(await spor(h, "1.1.1.1", "s2")).toBe("svar");
  });

  it.each([["a new id every time", (n: number) => `s${n}`], ["an empty id", () => ""], ["no id", () => undefined],
    ["an id that is not text", (n: number) => ({ n })]])("the IP cap stops %s", async (_navn, id) => {
    const h = lag({ tenantKey: "t", sessionTokens: 200, ipTokens: 300 });
    for (let n = 0; n < 3; n++) expect(await spor(h, "1.1.1.1", id(n))).toBe("svar");
    expect(await spor(h, "1.1.1.1", id(4))).toBe("stoppet");
    expect(m.kall).toBe(3);
  });

  it("two IP addresses do not affect each other", async () => {
    const h = lag({ tenantKey: "t", ipTokens: 100 });
    expect(await spor(h, "1.1.1.1", "a")).toBe("svar");
    expect(await spor(h, "1.1.1.1", "b")).toBe("stoppet");
    expect(await spor(h, "2.2.2.2", "c")).toBe("svar");
  });

  it("opens again when the window has passed, counted from the first use", async () => {
    const o = (now: number) => ({ tenantKey: "t", ipTokens: 100, windowHours: 1, now });
    const v = { ip: "1.1.1.1" };
    recordVisitorUsage(o(0), v, 60);
    recordVisitorUsage(o(50 * 60_000), v, 60);
    expect(await checkVisitorCap(o(59 * 60_000), v)).toBe(false);
    expect(await checkVisitorCap(o(61 * 60_000), v)).toBe(true);
  });

  it("an app that sets no cap is never stopped", async () => {
    const h = lag(undefined);
    for (let n = 0; n < 5; n++) expect(await spor(h, "1.1.1.1", "s")).toBe("svar");
  });
});
