import {
  streamText,
  stepCountIs,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  UI_MESSAGE_STREAM_HEADERS,
  type FinishReason,
  type LanguageModelUsage,
  type ToolSet,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { checkRateLimit, getClientIp } from "./ratelimit";
import { logMessage } from "./turso";
import { resolveAccessContext as defaultResolveAccessContext } from "./access-context";
import { resolveChatModel } from "./model";
import { sendGenerationEvent } from "./posthog";
import { runBackground } from "./scheduler";
import { checkSpendCap, recordUsage } from "./spendcap";
import { checkVisitorCap, recordVisitorUsage, type Visitor } from "./visitorcap";
import type {
  AfterTurnContext,
  ChatHandlerConfig,
  CheckAnswerContext,
  ChatProvider,
  ChatTurnUsage,
  LogMessagesInfo,
  PageInfo,
  PrepareTurnContext,
  PrepareTurnResult,
  RequestInfo,
} from "./types";

type ChatRequestBody = {
  messages: UIMessage[];
  referer?: string;
  sessionId?: string;
  pageUrl?: string;
  pageTitle?: string;
  faq?: boolean;
};

function textFromMessage(m: UIMessage): string {
  return (
    m.parts
      ?.filter((p) => p.type === "text")
      .map((p) => (p as { type: "text"; text: string }).text)
      .join("\n") ?? ""
  );
}

function shouldLogMessages(
  logMessages: ChatHandlerConfig["logMessages"],
  info: LogMessagesInfo,
): boolean {
  if (logMessages === undefined) return true;
  if (typeof logMessages === "boolean") return logMessages;
  return logMessages(info);
}

function omitTool(tools: ToolSet, name: string): ToolSet {
  if (!(name in tools)) return tools;
  const next = { ...tools };
  delete next[name];
  return next;
}

function checkAnswerIssue(result: unknown): string | undefined {
  if (result == null || result === true) return undefined;
  if (typeof result === "string") return result || undefined;
  if (typeof result === "object") {
    const obj = result as { message?: unknown; error?: unknown; ok?: unknown };
    if (obj.ok === false) {
      if (typeof obj.message === "string" && obj.message) return obj.message;
      if (typeof obj.error === "string" && obj.error) return obj.error;
      return "checkAnswer failed";
    }
    if (typeof obj.message === "string" && obj.message) return obj.message;
    if (typeof obj.error === "string" && obj.error) return obj.error;
  }
  return undefined;
}

/**
 * Emits a full UI-message stream carrying a single assistant text turn, so the
 * widget renders `message` as a normal reply instead of showing nothing. Chunk
 * order matches toUIMessageStreamResponse:
 *   start -> text-start -> text-delta -> text-end -> finish -> [DONE]
 */
function uiTextStreamResponse(message: string, id: string): Response {
  const body =
    `data: ${JSON.stringify({ type: "start", messageId: id })}\n\n` +
    `data: ${JSON.stringify({ type: "text-start", id })}\n\n` +
    `data: ${JSON.stringify({ type: "text-delta", id, delta: message })}\n\n` +
    `data: ${JSON.stringify({ type: "text-end", id })}\n\n` +
    `data: ${JSON.stringify({ type: "finish", finishReason: "stop" })}\n\n` +
    `data: [DONE]\n\n`;
  return new Response(body, { status: 200, headers: UI_MESSAGE_STREAM_HEADERS });
}

type StreamTextResult = ReturnType<typeof streamText>;

const TOMT_SVAR_ID = "empty-answer";

/** The chunks that say `message`, for an answer that was cut before it had any text. */
const meldingsDeler = (message: string): UIMessageChunk[] => [
  { type: "text-start", id: TOMT_SVAR_ID },
  { type: "text-delta", id: TOMT_SVAR_ID, delta: message },
  { type: "text-end", id: TOMT_SVAR_ID },
];

/**
 * A model that thinks first can use the whole of `maxOutputTokens` before it writes a word. The visitor then gets
 * `message` in place of an empty reply. An answer that is only a tool or a `data-*` part and ended by itself is whole.
 */
function medMeldingNarTom(message: string): TransformStream<UIMessageChunk, UIMessageChunk> {
  let harTekst = false;
  return new TransformStream({
    transform(del, kontroll) {
      if (del.type === "text-delta" && del.delta) harTekst = true;
      if (del.type === "finish" && del.finishReason === "length" && !harTekst) {
        for (const d of meldingsDeler(message)) kontroll.enqueue(d);
        // What the visitor reads now is a whole message, not a cut one.
        kontroll.enqueue({ ...del, finishReason: "stop" });
        return;
      }
      kontroll.enqueue(del);
    },
  });
}

/** Per-turn timing and identity, carried into the `afterTurn` context. */
type TurnMeta = { model: string; provider: ChatProvider; startedAt: number };

function toTurnUsage(u: LanguageModelUsage): ChatTurnUsage {
  return {
    inputTokens: u.inputTokens,
    cachedInputTokens: u.inputTokenDetails?.cacheReadTokens ?? u.cachedInputTokens,
    outputTokens: u.outputTokens,
  };
}

/**
 * Streams the model's UI-message chunks (without `finish`), waits for the model
 * to complete, runs `afterTurn` (which may write `data-*` parts), then sends
 * `finish`. A throwing hook is reported and the stream still ends normally.
 */
function afterTurnResponse(
  result: StreamTextResult,
  cfg: ChatHandlerConfig,
  turnCtx: PrepareTurnContext,
  meta: TurnMeta,
  headers: Record<string, string> | undefined,
  onError: (error: unknown) => string,
): Response {
  const stream = createUIMessageStream({
    onError,
    execute: async ({ writer }) => {
      const reader = result.toUIMessageStream({ sendFinish: false, onError }).getReader();
      let firstTextMs: number | undefined;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (firstTextMs === undefined && value.type === "text-delta") firstTextMs = Date.now() - meta.startedAt;
        writer.write(value);
      }
      const totalMs = Date.now() - meta.startedAt;
      let finishReason: FinishReason = "error";
      let done: {
        text: string;
        steps: Awaited<StreamTextResult["steps"]>;
        usage: LanguageModelUsage;
      } | null = null;
      try {
        const [text, steps, reason, usage] = await Promise.all([
          result.text,
          result.steps,
          result.finishReason,
          result.totalUsage,
        ]);
        finishReason = reason;
        done = { text, steps, usage };
      } catch {
        // The model stream failed; `onError` above already reported it. Skip the hook.
      }
      if (done) {
        try {
          const ctx: AfterTurnContext = {
            ...turnCtx,
            text: done.text,
            steps: done.steps.length,
            toolCalls: done.steps.flatMap((s) => s.toolCalls.map((c) => c.toolName)),
            model: meta.model,
            provider: meta.provider,
            usage: toTurnUsage(done.usage),
            firstTextMs,
            totalMs,
            writer: { write: (part) => writer.write(part) },
          };
          await cfg.afterTurn?.(ctx);
        } catch (err) {
          console.error("[chat] afterTurn failed:", err);
          cfg.onStreamError?.(err);
        }
        if (cfg.maxOutputTokens !== undefined && finishReason === "length" && firstTextMs === undefined) {
          for (const d of meldingsDeler(cfg.errorMessage)) writer.write(d);
          finishReason = "stop";
        }
      }
      writer.write({ type: "finish", finishReason });
    },
  });
  return createUIMessageStreamResponse({ stream, ...(headers ? { headers } : {}) });
}

type Bruk = { totalTokens?: number | undefined };

/** What the turn used. After a step that failed the SDK gives no total: then what the steps before it used. */
function brukteTokens(total: Bruk | undefined, steg: readonly { usage?: Bruk }[] = []): number {
  return total?.totalTokens || steg.reduce((sum, s) => sum + (s.usage?.totalTokens || 0), 0);
}

/**
 * Builds the generic POST handler for the chat endpoint. Everything tenant-
 * specific (model, system prompt, content source, tools, access seam, copy,
 * limits) is injected via config; the pipeline (rate-limit -> abuse guards ->
 * log -> stream -> tool loop) is shared.
 */
export function createChatHandler(cfg: ChatHandlerConfig) {
  const maxMessages = cfg.maxMessages ?? 30;
  const maxMsgChars = cfg.maxMsgChars ?? 4000;
  const maxTotalChars = cfg.maxTotalChars ?? 16000;
  const stepCount = cfg.stepCount ?? 3;
  const resolveCtx = cfg.resolveAccessContext ?? defaultResolveAccessContext;
  const provider = cfg.provider ?? "anthropic";
  const searchToolName = cfg.searchToolName ?? "search";

  // Last line of defence: any unexpected throw (a dead Redis, a tenant
  // `getTools`/`resolveAccessContext` blowing up) used to surface as a bare 500
  // with an empty body — the widget just sat there. Report it, then answer with
  // the tenant's error copy so the user always sees *something*.
  return async function POST(req: Request): Promise<Response> {
    try {
      return await handle(req);
    } catch (err) {
      console.error("[chat] unhandled handler failure:", err);
      cfg.onStreamError?.(err);
      return uiTextStreamResponse(cfg.errorMessage, "chat-handler-error");
    }
  };

  async function handle(req: Request): Promise<Response> {
    const startedAt = Date.now();
    const ip = getClientIp(req);
    if (!(await checkRateLimit(ip, cfg.rateLimit))) {
      return new Response("Rate limit exceeded", { status: 429 });
    }

    let rawBody = "";
    try {
      rawBody = await req.text();
    } catch {
      return new Response("Bad request", { status: 400 });
    }

    if (cfg.verifyRequest) {
      let ok = false;
      try {
        ok = await cfg.verifyRequest(req, rawBody);
      } catch (err) {
        console.error("[chat] verifyRequest failed:", err);
        cfg.onStreamError?.(err);
        return new Response("Unauthorized", { status: 401 });
      }
      if (!ok) return new Response("Unauthorized", { status: 401 });
    }

    let body: ChatRequestBody;
    try {
      body = JSON.parse(rawBody) as ChatRequestBody;
    } catch {
      return new Response("Bad request", { status: 400 });
    }

    const { messages, referer, sessionId } = body;
    const page: PageInfo = {
      url: (body.pageUrl ?? "").slice(0, 300),
      title: (body.pageTitle ?? "").slice(0, 200),
    };
    const faq = body.faq === true ? true : body.faq === false ? false : undefined;
    const sid = sessionId || "anonymous";
    const logIpVal = cfg.logIp ? ip : undefined;

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > maxMessages) {
      return new Response("Bad request", { status: 400 });
    }
    let totalChars = 0;
    for (const m of messages) {
      const len = textFromMessage(m).length;
      if (len > maxMsgChars) return new Response("Message too long", { status: 400 });
      totalChars += len;
    }
    if (totalChars > maxTotalChars) return new Response("Conversation too long", { status: 400 });

    const info: RequestInfo = {
      messages,
      referer: referer ?? null,
      page,
      ip,
      faq,
    };
    const persist = shouldLogMessages(cfg.logMessages, { ...info, sessionId: sid });

    const last = messages[messages.length - 1];
    if (persist && last && last.role === "user") {
      logMessage({
        sessionId: sid,
        messageId: last.id,
        role: "user",
        content: textFromMessage(last),
        referer: referer ?? null,
        ip: logIpVal,
      });
    }

    // Per-tenant spend cap: short-circuit before any model call.
    if (cfg.spendCap && !(await checkSpendCap(cfg.spendCap))) {
      return uiTextStreamResponse(cfg.errorMessage, "spend-cap-error");
    }
    const visitor: Visitor = { ip, sessionId };
    if (cfg.visitorCap && !(await checkVisitorCap(cfg.visitorCap, visitor))) {
      return uiTextStreamResponse(cfg.errorMessage, "visitor-cap-error");
    }

    let modelMessages;
    try {
      modelMessages = await convertToModelMessages(messages);
    } catch (err) {
      console.error("[chat] convertToModelMessages failed:", err);
      return new Response("Invalid messages", { status: 400 });
    }

    let content = "";
    if (cfg.getContent) {
      try {
        content = await cfg.getContent();
      } catch (err) {
        // Don't silently answer ungrounded on a knowledge-source outage — report it.
        console.error("[chat] content fetch failed:", err);
        cfg.onStreamError?.(err);
      }
    }

    const access = await resolveCtx(req);
    let tools = cfg.getTools(access, info);

    let turn: PrepareTurnResult | void = undefined;
    if (cfg.prepareTurn) {
      try {
        turn = await cfg.prepareTurn({ req, access, info, sessionId: sid, tools });
      } catch (err) {
        console.error("[chat] prepareTurn failed:", err);
        cfg.onStreamError?.(err);
      }
    }
    if (turn?.disableSearchTool) {
      tools = omitTool(tools, searchToolName);
    }

    const systemPrompt = cfg.buildSystemPrompt(content, page);
    const pageBlock = cfg.buildPageBlock?.(page) ?? "";
    const extraBlock = turn?.extraSystemBlock ?? "";

    // Per-turn model/provider; never stored outside this call, so it cannot leak into the next turn.
    const turnProvider = turn?.provider ?? provider;
    const turnModel = turn?.model ?? cfg.model;
    // The tenant key belongs to the handler's provider; do not send it to another one.
    const turnApiKey = turnProvider === provider ? cfg.apiKey : undefined;

    type CacheControl = { type: "ephemeral"; ttl?: "5m" | "1h" };
    type SystemMsg = {
      role: "system";
      content: string;
      providerOptions?: { anthropic: { cacheControl: CacheControl } };
    };
    const cacheControl: CacheControl = cfg.cacheTtl
      ? { type: "ephemeral", ttl: cfg.cacheTtl }
      : { type: "ephemeral" };
    const cachedSystem: SystemMsg = {
      role: "system",
      content: systemPrompt,
      ...(turnProvider === "anthropic" ? { providerOptions: { anthropic: { cacheControl } } } : {}),
    };

    const systemMessages: SystemMsg[] = [cachedSystem];
    if (cfg.buildPageBlock && pageBlock) {
      systemMessages.push({ role: "system", content: pageBlock });
    }
    if (extraBlock) {
      systemMessages.push({ role: "system", content: extraBlock });
    }

    const result = streamText({
      model: resolveChatModel(turnModel, turnProvider, turnApiKey),
      ...(cfg.providerOptions ? { providerOptions: cfg.providerOptions } : {}),
      ...(cfg.maxOutputTokens === undefined ? {} : { maxOutputTokens: cfg.maxOutputTokens }),
      // Cache the (large, stable) system prompt via a cache breakpoint on the
      // system message — top-level providerOptions does NOT cache the system
      // string. Cuts input tokens ~70% on repeat turns. Page / per-turn blocks
      // stay uncached so they do not bust that breakpoint.
      messages: [...systemMessages, ...modelMessages],
      stopWhen: stepCountIs(stepCount),
      tools,
      onFinish: async ({ text, totalUsage, steps }) => {
        const tokens = brukteTokens(totalUsage, steps);
        if (cfg.spendCap) recordUsage(cfg.spendCap, tokens);
        if (cfg.visitorCap) recordVisitorUsage(cfg.visitorCap, visitor, tokens);
        if (cfg.posthog && totalUsage) {
          sendGenerationEvent(
            cfg.posthog,
            {
              sessionId: sid,
              model: turnModel,
              provider: turnProvider,
              usage: toTurnUsage(totalUsage),
              latencyMs: Date.now() - startedAt,
              ...(cfg.posthog.captureContent
                ? { inputText: last && last.role === "user" ? textFromMessage(last) : "", outputText: text }
                : {}),
            },
            cfg.onStreamError,
          );
        }
        if (persist && text && last) {
          logMessage({
            sessionId: sid,
            messageId: `assistant-${last.id}`,
            role: "assistant",
            content: text,
            referer: referer ?? null,
            ip: logIpVal,
          });
        }
        if (cfg.checkAnswer && text) {
          const checkCtx: CheckAnswerContext = {
            req,
            access,
            info,
            sessionId: sid,
            tools,
            text,
          };
          try {
            const issue = checkAnswerIssue(await cfg.checkAnswer(text, checkCtx));
            if (issue) {
              console.error("[chat] checkAnswer:", issue);
              cfg.onStreamError?.(new Error(issue));
            }
          } catch (err) {
            console.error("[chat] checkAnswer failed:", err);
            cfg.onStreamError?.(err);
          }
        }
      },
      onError: ({ error }) => {
        console.error("[chat] stream error:", error);
        cfg.onStreamError?.(error);
      },
    });

    // A visitor who closes the chat stops reading, and then nothing pulls the model's stream to its end: `onFinish`
    // never runs and the tokens are never counted. Read it to the end here too, whoever else reads it.
    runBackground(Promise.resolve(result.consumeStream()));

    const onError = (error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      console.error("[chat] response error:", msg);
      cfg.onStreamError?.(error);
      return cfg.errorMessage;
    };

    if (cfg.afterTurn) {
      const turnCtx: PrepareTurnContext = { req, access, info, sessionId: sid, tools };
      const meta: TurnMeta = { model: turnModel, provider: turnProvider, startedAt };
      return afterTurnResponse(result, cfg, turnCtx, meta, turn?.extraHeaders, onError);
    }

    const headers = turn?.extraHeaders ? { headers: turn.extraHeaders } : {};
    if (cfg.maxOutputTokens !== undefined) {
      const stream = result.toUIMessageStream({ onError }).pipeThrough(medMeldingNarTom(cfg.errorMessage));
      return createUIMessageStreamResponse({ stream, ...headers });
    }
    return result.toUIMessageStreamResponse({ ...headers, onError });
  }
}
