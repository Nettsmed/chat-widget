# @nettsmed/chat-widget

Shared core for the Nettsmed AI chat-widget fleet. The UI shell, markdown/data-bar
rendering, the generic API-route pipeline (rate-limit, abuse guards, Turso
logging, streaming + tool loop), the `widget.js` embed loader and the
site-bridge live here. Each consumer supplies only its config (theme, copy),
system prompt, tools/data adapter and host plugins.

**Visibility:** this repository is **public** on GitHub. Keep tenant-specific
prompts, secrets, pricing, policy text, tools, and customer data out of the
package — only generic engine hooks and helpers belong here.

## Consume (per-customer app)

`package.json`:
```jsonc
"@nettsmed/chat-widget": "github:Nettsmed/chat-widget#v0.8.0"
```
`next.config.ts`: `transpilePackages: ["@nettsmed/chat-widget"]`

`app/globals.css` (after `@import "tailwindcss";`):
```css
@import "@nettsmed/chat-widget/styles.css";
@source "../node_modules/@nettsmed/chat-widget/src"; /* depth differs per repo */
```

```tsx
import { ChatWidget } from "@nettsmed/chat-widget";
import { config } from "@/lib/widget-config";
<ChatWidget embed config={config} />
```

```ts
import { createChatHandler } from "@nettsmed/chat-widget/server";
export const POST = createChatHandler({ model, buildSystemPrompt, getContent, getTools, errorMessage });
```

A v0.7.x-style config (no new options) is unchanged. Optional v0.8.0 hooks:

```ts
import {
  createChatHandler,
  resolveChatModel,
  redactPII,
  verifyTimestampedHmac,
} from "@nettsmed/chat-widget/server";

export const POST = createChatHandler({
  model: process.env.CHAT_MODEL ?? "claude-haiku-4-5",
  provider: "anthropic", // or "openai" (+ optional peer @ai-sdk/openai ^3)
  buildSystemPrompt: (content) => content,          // cached system block
  buildPageBlock: (page) => `Page: ${page.title} ${page.url}`, // uncached
  logMessages: (info) => !info.sessionId.startsWith("tmp-"),
  prepareTurn: async () => ({
    extraSystemBlock: undefined,
    extraHeaders: { "X-Jev-Route": "prompt_only" }, // widget already reads this
    disableSearchTool: false,
  }),
  checkAnswer: (text) => {
    // Report only — do not rewrite `text`.
    if (!text) return { message: "empty answer" };
  },
  verifyRequest: async (req, rawBody) =>
    verifyTimestampedHmac({
      secret: process.env.CHAT_HMAC_SECRET!,
      timestamp: req.headers.get("x-timestamp") ?? "",
      body: rawBody,
      signature: req.headers.get("x-signature") ?? "",
      maxAgeMs: 5 * 60_000,
    }),
  getTools: (_ctx, info) => {
    void info.page;
    void info.ip;
    void info.faq;
    return {};
  },
  errorMessage: "Beklager, noe gikk galt.",
});

void resolveChatModel; // also: resolveAnthropicModel (unchanged)
void redactPII;        // generic email + Norwegian phone redaction
```

### `afterTurn` (v0.9.0)

Optional hook that runs after the model finishes and before the stream closes. Use it to write
`data-*` parts (e.g. a stored plan the user can approve) that the client reads from `message.parts`.
The stream order is: model parts, your `data-*` parts, `finish`. If the hook throws, the error goes to
`onStreamError` and the stream still ends normally. Without the hook the response is unchanged.

```ts
afterTurn: async ({ text, steps, toolCalls, sessionId, writer }) => {
  writer.write({ type: "data-plan", id: "plan-1", data: { ops: [] } });
},
```

### Model options, model per turn, usage and timings (v0.10.0)

All optional; without them the handler behaves exactly as v0.9.2.

`providerOptions` goes straight to `streamText` (e.g. turn thinking off to cut time to first text):

```ts
providerOptions: { anthropic: { thinking: { type: "disabled" }, effort: "low" } },
```

`cacheTtl` sets the lifetime of the system-prompt cache breakpoint (Anthropic only; unset keeps the default):

```ts
cacheTtl: "1h", // "5m" | "1h"
```

`prepareTurn` may return `model` and/or `provider` for that turn only (omitted: the handler's own):

```ts
prepareTurn: ({ info }) => (info.faq ? { model: "claude-haiku-4-5-20251001" } : undefined),
```

`afterTurn` also receives `model`, `provider`, `usage` (summed across steps), `firstTextMs` (request start
to first text, undefined when no text) and `totalMs`:

```ts
afterTurn: ({ model, usage, firstTextMs, totalMs }) => {
  log({ model, ...usage, firstTextMs, totalMs }); // usage: inputTokens, cachedInputTokens, outputTokens
},
```

### PostHog `$ai_generation` events (v0.11.0)

Optional. With `posthog` set, each finished assistant turn sends one server-side `$ai_generation` event, so
PostHog LLM analytics shows cost per conversation and tenant. It carries model, provider, token counts, latency
(seconds), `$ai_trace_id` (the chat session id) and `tenant`. It never carries message content and no IP;
`distinct_id` is the session id, with `$process_person_profile: false` and `$geoip_disable: true`.

```ts
posthog: { apiKey: process.env.POSTHOG_KEY!, host: "https://eu.i.posthog.com", tenant: "acme" }, // host, tenant optional
```

Fire-and-forget over plain `fetch` (no dependency). A failure is passed to `onStreamError`; the stream is
never delayed or broken. Without `posthog` nothing is sent.

#### Opt-in message content: `captureContent` (v0.12.0)

```ts
posthog: { apiKey: process.env.POSTHOG_KEY!, captureContent: true } // default false
```

With `captureContent: true` the event also carries `$ai_input` (the user's latest message only, as
`[{ role: "user", content }]`) and `$ai_output_choices` (the final assistant text). **This sends message content,
masked, to PostHog.** Check that your privacy notice and data processing agreement cover it. Never included:
system prompt, retrieved knowledge, tool output. Each field is cut to 4000 characters.

Masking (`maskPii`, also exported from `/server`) runs before sending: emails become `[e-post]`, phone numbers
(Norwegian 8 digits with optional `+47`/`0047`, any `+<digits>`) `[telefon]`, Norwegian org numbers `[org.nr]`, and
runs of 11+ digits (card/account numbers) `[nummer]`. Prices such as "4 799 kr" and years are left alone. Masking
is pattern-based and best effort: names and free-text addresses are not masked.

### `MessageText` autoLinks and sameOriginTarget (v0.9.0)

```tsx
<MessageText
  text={text}
  tone="bot"
  autoLinks={[{ pattern: /\bNS-\d+\b/g, href: (m) => `/oppgaver/${m}` }]}
  sameOriginTarget="_self"
/>
```

`autoLinks` turns matches in plain text into links (not inside code or existing links; the `g` flag is
optional). `sameOriginTarget` sets the target for root-relative links (`/x`, not `//x`); without it the
existing link rules apply.

## Theming

Brand colors are `--cw-*` CSS variables set from `config.colors` on the widget
root. Class strings are identical across tenants, so Tailwind scans the package
once. Never use per-brand arbitrary hex classes in the package.

## Caps on use and cost (v0.25.0)

All optional; without them the handler behaves as before. A public chat on a customer's own key should set every one.

```ts
export const POST = createChatHandler({
  // …
  rateLimit: { limit: 10, window: "60 s" },   // requests per IP address
  stepCount: 3,                                // model calls per question
  maxOutputTokens: 800,                        // per model call: a question writes at most stepCount × this
  visitorCap: { tenantKey: "acme", sessionTokens: 60_000, ipTokens: 300_000 }, // 24 h from the first use
  spendCap: { tenantKey: "acme", dailyTokens: 1_000_000, monthlyTokens: 15_000_000 }, // the whole site, UTC
});
```

- The numbers are a starting point, not a rule. Input counts too: the system prompt is sent with every call.
- **`ipTokens` is the guard, and required.** The session id comes from the browser and can be new for every request, so
  `sessionTokens` only evens out honest use. Guests on the same wifi share an address: set `ipTokens` several times
  higher.
- A visitor who meets a cap gets `errorMessage`, and the model is not called. The check runs before the answer and the
  count after it, so requests at the same time can pass a cap by a few turns.
- A model that thinks before it writes spends from `maxOutputTokens` too. An answer cut before it had any text is
  replaced by `errorMessage`; one cut later is shown as far as it came.
- **Shared between server instances only with Upstash** (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`). Without
  it each instance counts for itself. A Redis that does not answer closes the caps: no answers, no cost.
- A visitor who closes the chat halfway is counted: the handler reads the model's answer to the end in the background.
  Call `setBackgroundRunner(after)` (Next) or `setBackgroundRunner(waitUntil)` so the platform lets it.
- Set a hard limit with the model provider as well. It is the only cap that does not depend on this code.

## Use from raw serverless (non-Next)

`./server` has no React/Next dependency. In a plain Vercel Node/Edge function:

```ts
import { createChatHandler, setBackgroundRunner } from "@nettsmed/chat-widget/server";
// Optional: forward background work to the platform if available.
// import { waitUntil } from "@vercel/functions"; setBackgroundRunner(waitUntil);

export const POST = createChatHandler({
  model: "claude-haiku-4-5",
  apiKey: process.env.CLIENT_ANTHROPIC_KEY,          // BYOK (optional)
  spendCap: { tenantKey: "tilbud", dailyTokens: 200_000 },
  buildSystemPrompt: (content, page) => `...`,
  getTools: () => ({}),
  errorMessage: "Beklager, noe gikk galt.",
});
```

## Core (`./kjerne`)

What every format runs on, without a UI: the stream, one conversation, the store, and `sendFraRute`, a ready connection to a
route made with `createChatHandler`. How the package is layered and where a change belongs: [docs/lag.md](docs/lag.md).

## Guest panel (`./panel`)

A corner button and a conversation for a public site, on the bar's streaming, sheet and accessibility. One component, the
site's own tokens and texts in any language: [docs/panel.md](docs/panel.md). For a new public site, use this and not
`ChatWidget`.

## Reading format (`./lese`)

For a document someone reads: a field at the foot, an answer at the marked text, and a panel to ask on in:
[docs/lese.md](docs/lese.md).

## Dashboard bar (`./bar`)

The AI bar for dashboards (Utsikt, intern.nettsmed) is a separate surface with its own contract:
[docs/bar-contract.md](docs/bar-contract.md). `@nettsmed/chat-widget/bar` holds the types and stream helpers and
imports nothing from `ai`, so apps on `ai` 6 and 7 can both use it; `./bar/kontrakt-test` gives the app's vitest run
`barKontrakt` and `barTokens`. Agent rules to paste into the app's `AGENTS.md`: [AGENTS-block.md](AGENTS-block.md).

```tsx
import { AiBar } from "@nettsmed/chat-widget/bar";
import "@nettsmed/chat-widget/bar.css"; // reads the tokens in docs/bar-contract.md; the app defines them

<AiBar
  tolkKommando={tolkKommando}          // (tekst, kontekst) => Tolking, on every keystroke
  send={send}                          // (melding, kontekst, signal) => AsyncIterable<BarHendelse>
  kontekst={kontekst}                  // the app's own; passed through, never read
  kontekstChip={<span className="cw-bar-chip">TSK-22683</span>}
/>
```

What it does:

- **Bar:** text field, the app's context chip, Send, and Stop while a stream runs.
- **Hint line:** from `tolkKommando` on every keystroke: the command's description (`grep`), the error (`feil`), or
  nothing. Enter runs `kjor` on `grep` and shows its `melding` (with «Angre» when the app gives `angre`), shows the
  error on `feil`, and calls `send` on `ai`. ⌘⏎ (Ctrl+Enter) always calls `send`. Shift+Enter is a new line.
- **Thread** above the bar: the question, `status` lines, the text as it streams (markdown via `MessageText`),
  `erstatt`, `data` parts through `renderData`, «Stoppet», and an error line with «Prøv igjen» (resends; hidden when
  the `feil` event says `kanProvesIgjen: false`). It stays at the bottom while streaming; scrolled up it stays put
  and shows «Nytt svar».
- **Keys:** ⌘J (Ctrl+J) focuses the bar and shows the thread; Esc hides the thread (closes the sheet on
  mobile) when the focus is inside the bar.
- **Mobile** (under `mobilBredde`, default 760 px): a pill «Skriv eller spør» opens a near full-height sheet with the
  same thread and field. Drag it down to hide it; the pill then shows the running answer's status. Slots for a mic,
  head buttons and start chips: docs/bar-contract.md § The mobile sheet.
- One stream at a time per conversation: Enter on a question while an answer is coming shows a hint instead of sending.

Props beyond the contract:

| Prop | What |
|---|---|
| `kontekstChip?: ReactNode` | Drawn inside the field. Class `cw-bar-chip` gives the bar's chip look. |
| `kontekstListe?: KontekstElement[]`, `onFjernKontekst?: (id) => void` | Context chips (`{ id, label, kort? }`; `kort` is shown instead of `label`): ✕, «+N», Backspace, flash. The app owns the list; `tolkKommando` and `send` get it whole. Rows: `useKontekstRad`, `KontekstTast`. docs/bar-contract.md § Context chips. |
| `renderData?: (del, { tur, nestenKommando }) => ReactNode` | Draws `data` parts; without it they are not shown. With `nestenKommando` true, show the part but hold any action until the user confirms. |
| `renderTekst?: (tekst, { tur }) => ReactNode` | Draws every answer's text instead of the package's own markdown, which is then never run. For an app with its own rule for links and images. |
| `traad?: BarTraad`, `onTraadEndret?: (t) => void` | Controlled thread: the app owns it and its storage. `BarTraad` is plain JSON (`{ turer: BarTur[], id? }`). Without them the bar keeps its own. |
| `tekster?: Partial<BarTekster>` | Every text the bar shows; Norwegian defaults in `STANDARD_TEKSTER`. |
| `mobilBredde?: number` | Width (px) below which the pill and sheet are used. Default 760. |
| `className?: string` | Added to the root (`.cw-bar`). |

`historikk` for `send` holds the finished turns before the question (user text and answer, with the `ferdig` id);
stopped and failed turns are left out. Helpers: `medHendelse`, `tilHistorikk`, `TOM_TRAAD`.

**On marked text:** `AiInline` is the same AI inside a text editor: a pill, a card with the app's actions, removed and
added words, Godta and Angre. It works with any editor and never writes to the document itself. See
[docs/bar-contract.md § The inline card](docs/bar-contract.md#the-inline-card). Demo: `/inline.html`.

Demo: `npm run demo` serves `demo/` (a fake app with the prototype's scenarios: `?scenario=normal|treg|feil|brudd|lang`).
`?chips=3` (or `?chips=TSK-108,TSK-103`) starts with rows as context chips; hold over a row and press ⌘E.
`npm run screenshots` writes light screenshots at 1440 and 390 px to `docs/screenshots/` (Playwright's Chromium, or
the system Chrome).

## Distribution

From 0.13.0 the package is on npm. New consumers install with a caret range:

```sh
npm i @nettsmed/chat-widget@^0.13.0
```

Existing apps that pin a git tag (`github:Nettsmed/chat-widget#v0.12.0`) keep working: CI still creates
the tag `vX.Y.Z` for every release. Customers adopt new versions independently (no forced fleet rollout).

To get bump PRs in an app, add the `npm` ecosystem to its `.github/dependabot.yml`:

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
```

## Releasing

Raise `version` in `package.json` (and `package-lock.json`), move the CHANGELOG entries under a
`## [X.Y.Z] - date` heading, and merge the PR. CI (`publish` job in `.github/workflows/ci.yml`) then:

1. runs `scripts/release-check.sh <name> <version>`; a version already on npm prints "already published"
   and is never published again;
2. otherwise runs `npm publish --provenance --access public` using npm trusted publishing (OIDC, no token);
3. creates and pushes the tag `vX.Y.Z` if it does not exist. Pull requests run `npm publish --dry-run`.

npm trusted publishing is configured (done once; the first version was published by hand because npm cannot
configure a trusted publisher for a package that does not exist yet). What it relies on:

- npmjs.com, package settings, Trusted Publisher (GitHub Actions): organization `Nettsmed`, repository
  `chat-widget`, workflow filename `ci.yml`, environment `npm-publish`. The environment name in
  `ci.yml` (`environment: npm-publish`) must match the one on npm exactly (the 0.14.0 to 0.16.0 releases published through it).
- GitHub repo settings: environment `npm-publish` with a deployment-branch rule that allows only `main`. npm
  matches repo and workflow file, not the branch, so this rule is what stops other branches from publishing.
- Only the `publish` job has `id-token: write`; the `check` job runs with `contents: read`.
- Provenance shows: `npm view @nettsmed/chat-widget --json` lists `dist.attestations.provenance`
  (`https://slsa.dev/provenance/v1`) for every version CI published (0.13.0 was published by hand, 0.14.0 and
  later by CI).
- Trusted publishing needs npm CLI 11.5.1+ and Node 22.14+. The Node 24 runner in `publish` bundles npm 11.21.3
  (seen in the CI log of the 0.16.0 release), so the workflow has no npm upgrade step. It prints the npm
  version and fails before publishing if it is older than 11.5.1; in that case add `npm install -g npm@^11.5.1` back.
  See https://docs.npmjs.com/trusted-publishers.
