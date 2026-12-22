# The bar contract

The source of truth for `@nettsmed/chat-widget/bar`: the dashboard AI bar shared by Utsikt, intern.nettsmed and later
apps. Locked here: the two functions the app supplies, the stream format, the token list, and the tests that hold
them. Code behind them may be rewritten. A change to anything in this file is a contract change: it needs a CHANGELOG
entry and a minor (pre-1.0) version bump.

Decided 2026-12-21 (TSK-22690). Started from the contract draft v0 (Utsikt resource
`48adf3d3bcd0456ea3b1f681358cf272`); § Changes from the draft lists what moved while the tests were built.

## What the package owns and what the app owns

The package owns what you see and press: the bar, the hint line, the thread, Stop, the error line, the mobile sheet.
The app owns what concerns its data: the command reader, the route to the model, the context, storage of threads and
access. The package never knows what a task is.

The app can drive the field and keep the keys for itself:

- `ref` (`AiBarHandle`): `settTekst(tekst)` puts text in the field as typing would (the hint is read again, the last
  outcome is cleared); `fokuser()` does what ⌘J does (shows the thread or opens the mobile sheet, focuses the field);
  `lukk()` does what Esc does (hides the thread or closes the mobile sheet) and is reported through
  `onApenEndret(false)`.
- `snarveier={false}`: the bar binds no `document` keys, neither ⌘J/Ctrl+J nor Esc. Default `true`. Enter and ⌘⏎ in
  the field are unchanged. The ⌘J hint in the field shows only when `snarveier` is true (and never on mobile).
- `pille="innebygd"`: the mobile pill sits in normal flow at its container's full width, so the app can place it in
  its own bottom bar. Default `"fast"`: fixed over the page bottom. The sheet is the same either way.
- `onApenEndret(apen)`: called when the thread (desktop) or the sheet (mobile) opens or closes. Not on mount, and not
  for the close the mobile layout does right after mount.
- `onTekstEndret(tekst)`: called whenever the field's text changes: typing, `settTekst`, and the clear after a command
  runs or a question is sent.

The bar holds the latest callbacks, so the app need not memoize them.

`./bar` imports nothing from `ai`, `@ai-sdk/*`, `next/*` or `server/` (`test/bar-framework-free.test.ts`), so an app
on `ai` 6 and an app on `ai` 7 can both import it. The widget (`.`) and `./server` stay on `ai ^6`; this contract does
not change what they claim.

## Exports

| Export | What |
|---|---|
| `@nettsmed/chat-widget/bar` | Types (`Tolking`, `GrepUtfall`, `BarMelding`, `BarUtsending`, `BarHendelse`, `TolkKommando<K>`, `Send<K>`), helpers `fraUiMeldingsDeler`, `tilNdjson`, `fraNdjson`, `avgrensStrom`, `erBarHendelse`, and `BAR_TOKENS` |
| `@nettsmed/chat-widget/bar/kontrakt-test` | `barKontrakt` and `barTokens` for the app's own vitest run (needs `vitest`) |
| `@nettsmed/chat-widget/bar` (inline) | `AiInline`, its types (`InlineMarkering<M>`, `InlineHandling`, `InlineSend<M>`, `InlineUtfall` …), `FRI_HANDLING`, `STANDARD_INLINE_TEKSTER`, `ordDiff` |
| `@nettsmed/chat-widget/bar.css` | The bar's stylesheet; reads the tokens below |

## The two functions

```ts
// K is the app's own context type. The bar passes it through and never reads it.
type Tolking =
  | { slag: "tom" }
  | { slag: "grep"; beskrivelse: string; kjor: () => Promise<GrepUtfall> } // runs without AI
  | { slag: "feil"; feil: string }                                          // a command with a bad argument; nothing is sent
  | { slag: "ai"; tekst: string; nestenKommando?: boolean };                // goes to send()

type GrepUtfall = { ok: true; melding?: string; angre?: () => Promise<void> } | { ok: false; feil: string };
type BarMelding = { rolle: "bruker" | "assistent"; tekst: string; id?: string };
type BarUtsending = { tekst: string; historikk: readonly BarMelding[] };

type TolkKommando<K> = (tekst: string, kontekst: K) => Tolking;
type Send<K> = (melding: BarUtsending, kontekst: K, signal: AbortSignal) => AsyncIterable<BarHendelse>;
```

Rules:

- `tolkKommando` is synchronous and pure. The bar calls it on every keystroke to draw the hint line, and never calls
  `kjor` before Enter. It writes nothing.
- Enter runs `kjor` on `grep`, shows the error on `feil`, and calls `send` on `ai`. ⌘⏎ calls `send` whatever the reading
  says. Prefixes that force AI («?», «/», «ai ») are the app's business inside `tolkKommando`.
- `nestenKommando` means the text looks like a mistyped command: the bar shows the answer but holds any action until
  the user confirms.
- The four readings mirror `feltModus` in Utsikt (tom, kommando, agent, feil), so Utsikt's adapter is thin.
- `send` is an in-process function, not a URL. How bytes travel (Server Action, route, NDJSON) is the app's business.

## The stream

```ts
type BarHendelse =
  | { type: "status"; tekst: string }                 // «Leser oppgaven …», a tool step. The first signal.
  | { type: "tekst"; delta: string }                  // markdown, appended
  | { type: "erstatt"; tekst: string }                // replaces the text so far (a retry, a cleaned final answer)
  | { type: "data"; navn: string; verdi: unknown }    // app-defined part, drawn by the app's own render prop
  | { type: "ferdig"; id?: string }
  | { type: "feil"; melding: string; kanProvesIgjen?: boolean };
```

Rules:

- A stream ends with exactly one `ferdig` or one `feil`, and it is the last event. The bar ignores anything after it
  (`avgrensStrom`).
- When `signal` aborts, the stream ends without `feil` and the bar shows «Stoppet». Ending means the iterator returns;
  rejecting with an error named `AbortError` (what `fetch` does) counts as a quiet stop too. The app must pass the
  signal on so the model call stops.
- An unknown `type`, or a known type without its fields, is ignored, so the format can grow.

Helpers, none of them importing `ai`:

- `fraUiMeldingsDeler(deler, { verktoyStatus?, signal?, feilTekst? })`: maps already parsed AI SDK UI message chunks to
  `BarHendelse` by shape. The app parses the bytes with its own `ai` version. Mapping: `text-delta` → `tekst`,
  `tool-input-start` → `status` (text from `verktoyStatus(toolName)`, default the tool name), `data-<navn>` → `data`,
  `reset-step` (ai 7) → `erstatt` with the text before the step, `error` → `feil` (`errorText`), `finish` → `ferdig`
  (with the `messageId` of `start`), `abort` → quiet end. Other chunks are skipped. A source that ends or throws
  without `finish` gives one `feil` with `kanProvesIgjen: true`. Abort is always quiet: once `signal` is
  aborted no further chunk is mapped (an `error` or `finish` chunk after abort yields nothing), and a source that
  rejects with an error named `AbortError` ends without `feil`, with or without a `signal` option.
  - A thrown error's own message never reaches the user: the `feil` text is generic («Svaret stoppet før det var
    ferdig.») unless the app passes `feilTekst(e)` and chooses what to show. The text of an `error` chunk is what
    the app's own `toUIMessageStream({ onError })` wrote, so the app controls it there too.
- `tilNdjson(hendelser)` → `ReadableStream<Uint8Array>` and `fraNdjson(strom)` → `AsyncIterable<BarHendelse>`: one JSON
  object per line, UTF-8. Both apply the stream rules; a line that is not JSON is skipped like an unknown event.

## The token list

`bar.css` reads these custom properties and defines none, like `@nettsmed/data-ui` (README § Token contract). No
fallback values in `var()`: a missing token must show in the app's design test. No literal colours, fonts or radii;
`color-mix()` only of a token over `transparent`. Names follow data-ui where the meaning is the same.

| Token | Used for |
|---|---|
| `--primary`, `--primary-strong`, `--primary-soft` | send button, command hint, focus ring; hover; focus wash |
| `--ink`, `--ink-muted` | text; hints, labels, timestamps |
| `--line` | hairlines and borders |
| `--surface`, `--surface-sunk`, `--page` | composer and sheet; chips and hover; the bar's own background |
| `--selected` | user message bubble, active row |
| `--danger` | error line and bad-command hint |
| `--font-sans`, `--font-mono` | text; keys and refs |
| `--radius-control`, `--radius-block`, `--radius-pill` | buttons; cards and composer; pills and chips |
| `--shadow-raised` | sheet and floating pill |

`BAR_TOKENS` must equal this table (`test/bar-design.test.ts` reads it). A new token is a contract change.

## The inline card

`AiInline<M>` from `@nettsmed/chat-widget/bar`: AI on marked text in any editor. A pill «Spør AI ⌘J», a card with the
app's actions and a free instruction, the answer as removed and added text, and an undo line. It imports no editor.

**The card never changes the document.** It calls the app's `godta` (or an extra action's `kjor`), and only when the
user presses it. Closing, stopping, an error and an explanation call neither.

```tsx
<div style={{ position: "relative" }}>       {/* the card is placed inside this and scrolls with it */}
  <Editor />
  <AiInline
    ref={ref}
    markering={markering}                    // { tekst, anker: () => DOMRect | null, data } or null
    handlinger={[
      { id: "bedre", navn: "Skriv bedre" },
      { id: "tone", navn: "Endre tone", under: [{ id: "formell", navn: "Mer formell" }] },
      { id: "forklar", navn: "Forklar", slag: "forklaring" },
    ]}
    send={send}                              // (bestilling, signal) => AsyncIterable<BarHendelse>
    godta={(forslag) => {                    // the one write
      skrivTilDokumentet(forslag.markering.data, forslag.tekst);
      return { ok: true, angre: () => angreIEditoren() };
    }}
    onApenEndret={(apen, { markering, fokus }) => {
      visMarkert(apen ? markering.data : null);
      if (!apen && fokus) editor.focus();
    }}
  />
</div>
```

What the app supplies:

- `markering`: the marked text now. `anker` gives viewport coordinates and is read again on scroll and resize. `data`
  is the app's own (a range); the card hands it back and never reads it. An empty `tekst` is a caret: no pill, all of
  the answer shows as added, and the button says «Sett inn».
- `handlinger`: `slag: "forklaring"` gives plain text without Godta. `under` is a second level; the choice comes as
  `bestilling.valg`. The free field comes as `handling: FRI_HANDLING` with `instruks`, and counts as a change.
- `send`: the bar's stream and its rules (§ The stream). `data` events are ignored.
- `godta(forslag)`: returns `{ ok: true, melding?, angre? }` or `{ ok: false, feil }`, which keeps the suggestion and
  shows `feil`. A thrown error shows a generic text. `forslag.tekst` is the stream's text as it came.
- `ekstra`: the app's own buttons on a finished answer (`gjelder`: `"endring"` by default, `"forklaring"`, `"alle"`).
  `kjor` returns what `godta` does, or `{ igjen: { handling, instruks? } }` for a new round on the suggestion
  (`bestilling.forslag`). `felt` asks for a line of text first.
- `renTekst`: how a text reads without its formatting. For showing only.

Rules for the app:

- Hide the editor's own toolbar while the card is open, and keep the text visibly marked (`onApenEndret`).
- When the document changes, call `ref.lukk()` and `ref.fjernAngre()`: the range and the undo no longer fit. Both are
  safe while `godta` itself runs and during `angre`: the undo line still comes, and «Angret» still stands.
- With an async `godta`, write before the first `await`. A `fjernAngre()` while its promise is pending cancels the undo
  that would follow, because the card cannot tell the app's own write from the user's typing. The message still comes,
  without «Angre».
- `angre` must refuse when the document has changed since the write, and change nothing: return `{ ok: false, feil }`,
  the shape `godta` uses, and the card shows `feil`. A blank `feil` or a thrown error shows «Kunne ikke angre.»,
  never the error's own message.
  Nothing returned, or `{ ok: true }`, means undone. Without this check an undo can overwrite newer text.
- ⌘J is taken in the capture phase, only on marked text, and never inside `.cw-bar`. `snarveier={false}` binds no
  `document` key. With several cards on a page, give each its own container: the key goes to
  the card whose parent element is the innermost around the focus.
  `visPille={false}` leaves out the pill, for an app that calls `ref.apne()` from its toolbar.
- An app with its own bar at the foot of the window passes `bunnOpptatt`: the px of the window's foot that the bar
  covers, measured by the app. The pill then stays above them, over the text with the phone's menu room when under it
  would land on the bar. With the keyboard up, the limit is the higher of the keyboard's top and the bar's top: the bar
  lies under the keys and takes no room from them. The bar is taken to stand at the window's foot as the browser counts it: on iOS Safari, where rects count from what shows, that is higher by the page's pan. The pill is placed again when the value changes. It never moves onto
  the marked text or the phone's Copy and Paste menu to get clear of the bar: with no room for all three, or none above
  the bar at all (a bar as tall as the window), it stands where it would without the bar. Default 0: nothing changes.

What the user gets: Enter accepts (or closes an explanation), a held Enter does not; Esc stops, then closes; Prøv
igjen sends the same again. The undo line stands for 8 seconds. The card's own keys (Esc, Enter,
its ⌘J, the arrows it uses) stop at the card and never reach a `document` listener in the app, also when React's root is
`document`; a listener in the capture phase still sees them. The comparison is of plain text, word by word; a
rewrite with little in common, or a very long one, shows as the old block and the new block.

Under `mobilBredde` (760 px), and on a touch screen of any width, the pill sits under the text, with room between them
for the phone's own Copy and Paste menu, and the card does not open the keyboard by itself. On a touch screen the card
also takes away the document's selection when it opens (the app marks the text, see `onApenEndret`), and `fokus` is
false on close: focusing the editor opens the keyboard and moves the page.

## The contract tests

In the package:

- `test/bar-framework-free.test.ts`: no file under `bar/` imports `ai`, `@ai-sdk/*`, `next/*` or `server/`.
- `test/bar-design.test.ts`: `bar/bar.css` breaks none of the token rules, defines no custom property, uses every
  listed token, and `BAR_TOKENS` equals the table above; plus one case per forbidden pattern.
- `test/bar-ui-deler.test.ts`: `fraUiMeldingsDeler` on chunks produced by the real `ai@6` and real `ai@7` (aliased
  devDependencies `ai6`, `ai7`) gives the same `BarHendelse` list.
- `test/bar-kontrakt.test.ts`: one end event per stream, abort gives no `feil`, unknown events ignored, NDJSON round
  trip; and `barKontrakt` and `barTokens` run against an example app.

For the apps, like data-ui's `./invariants`:

```ts
// test/bar.test.ts in the app
import { barKontrakt, barTokens } from "@nettsmed/chat-widget/bar/kontrakt-test";

barKontrakt({
  tolkKommando, send,
  kontekst: () => testKontekst,
  bivirkninger: () => skriveteller,          // optional: must not change while tolkKommando runs
  eksempler: {
    tolk: [{ tekst: "", slag: "tom" }, { tekst: "ferdig TSK-1", slag: "grep" }, { tekst: "hva haster?", slag: "ai" }],
    send: [{ tekst: "hva haster?", historikk: [] }],
  },
});
barTokens(["app/globals.css"]);               // the app's CSS files together define every token
```

`barKontrakt` registers three tests: `tolkKommando` gives the expected `slag`, the same reading twice and no side
effect; every `send` stream ends with exactly one end event, last; aborting after the first event ends the stream
without `feil` within `abortFrist` ms (default 2000).

## Installing on `ai` 7

`package.json` keeps the peer `ai ^6` (optional), because the widget and `./server` are only tested on 6. An app on
`ai` 7 that only uses `./bar`:

- pnpm: add `"pnpm": { "peerDependencyRules": { "allowedVersions": { "@nettsmed/chat-widget>ai": "7" } } }` to the
  app's `package.json`. Without it pnpm 10 warns and installs.
- npm: `npm install` fails with ERESOLVE until the widget itself supports `ai` 7. No such app exists today.

## Changes from the draft

- `BarMelding` was named but not defined in the draft: `{ rolle: "bruker" | "assistent"; tekst: string; id?: string }`.
- The `send` message type got a name, `BarUtsending`; the function types got names, `TolkKommando<K>` and `Send<K>`.
- Abort: rejecting with an `AbortError` counts as a quiet stop, besides returning.
- `fraUiMeldingsDeler` takes a second argument `{ verktoyStatus?, signal?, feilTekst? }`, maps `reset-step` to
  `erstatt`, and ends a source without `finish` in one retryable `feil`. A thrown error shows a generic text, never
  its own message (security review); `feilTekst` lets the app choose.
- New exports: `avgrensStrom` and `erBarHendelse` (the stream rules, for the bar and for apps), `BAR_TOKENS`.
- `barKontrakt` takes `kontekst` (a factory, since `send` and `tolkKommando` need one), `eksempler` split into `tolk`
  and `send`, and optional `bivirkninger` and `abortFrist`.
- The stylesheet is exported as `@nettsmed/chat-widget/bar.css` (file `bar/bar.css`).
