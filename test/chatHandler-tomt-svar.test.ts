// `maxOutputTokens` can be used up before the model has written a word. The visitor then gets `errorMessage`.
import { describe, expect, it, vi } from "vitest";
import { MockLanguageModelV3, simulateReadableStream } from "ai/test";

const m = vi.hoisted(() => ({ model: null as unknown }));
vi.mock("../server/model", () => ({ resolveChatModel: () => m.model }));
vi.mock("../server/turso", () => ({ logMessage: vi.fn() }));
import { createChatHandler } from "../server/chatHandler";

const bruk = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
const tekst = (t: string) => [{ type: "text-start", id: "a" }, { type: "text-delta", id: "a", delta: t }, { type: "text-end", id: "a" }];
async function svar(deler: unknown[], grunn: string, ekstra: object) {
  const chunks = [...deler, { type: "finish", finishReason: { unified: grunn, raw: grunn }, usage: bruk }];
  m.model = new MockLanguageModelV3({ doStream: async () => ({ stream: simulateReadableStream({ chunks }) }) as never });
  const handler = createChatHandler({
    model: "stub", buildSystemPrompt: () => "s", getTools: () => ({}), errorMessage: "Prøv igjen.", ...ekstra,
  });
  const messages = [{ id: "1", role: "user", parts: [{ type: "text", text: "hei" }] }];
  const res = await handler(new Request("https://x", { method: "POST", body: JSON.stringify({ messages }) }));
  const linjer = (await res.text()).split("\n").filter((l) => l.startsWith("data: {")).map((l) => JSON.parse(l.slice(6)));
  const slutt = linjer.find((l) => l.type === "finish")?.finishReason;
  return { slutt, typer: linjer.map((l) => l.type), tekst: linjer.filter((l) => l.type === "text-delta").map((l) => l.delta).join("") };
}

describe.each([["plain", {}], ["afterTurn", { afterTurn: () => {} }]])("an answer cut by the cap, %s", (_navn, ekstra) => {
  const tak = { maxOutputTokens: 50, ...ekstra };
  it("without any text shows errorMessage, before the one finish", async () => {
    const s = await svar([], "length", tak);
    expect(s.tekst).toBe("Prøv igjen.");
    expect(s.typer.at(-1)).toBe("finish");
    expect(s.typer.filter((t) => t === "finish")).toHaveLength(1);
    expect(s.slutt).toBe("stop"); // a whole message: a client that marks cut answers must not mark this one
  });
  it("with text is left as it is", async () => {
    expect(await svar(tekst("Halvt"), "length", tak)).toMatchObject({ tekst: "Halvt", slutt: "length" });
  });
  it("an empty answer that ended by itself is left as it is", async () => {
    expect((await svar([], "stop", tak)).tekst).toBe("");
  });
  it("without the cap nothing is added", async () => {
    expect((await svar([], "length", ekstra)).tekst).toBe("");
  });
});
