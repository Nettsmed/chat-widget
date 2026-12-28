# AGENTS.md

`@nettsmed/chat-widget`: the widget, the server surface, the AI bar (`./bar`), the guest panel (`./panel`,
`docs/panel.md`) and the reading format (`./lese`, `docs/lese.md`). The bar's contract is `docs/bar-contract.md`; `AGENTS-block.md` is the text consuming apps copy, not this file.

Three layers, `kjerne/` → `klosser/` → formats (`bar/`, `panel/`, `lese/`): read `docs/lag.md` before you add a file or move code.

## Invariants

Read before changing anything under `kjerne/`, `klosser/`, `bar/`, `panel/` or `lese/`. Each line is from `docs/bar-contract.md`; a change that breaks one needs
the contract changed first.

- A command never runs before Enter. `tolkKommando` is synchronous and pure and never runs `kjor`; ⌘⏎ always sends.
  While the app records (`opptak`) neither key does anything: half a sentence is never sent or run.
- What `send` gets for a turn is `tekst`, `historikk` (finished turns before it) and `kontekstListe` only when the app
  gave one. «Prøv igjen» on the last turn answers in place with the same message; on an older turn it asks again at
  the end with the whole history.
- The stream ends with exactly one `ferdig` or `feil`; nothing after it counts (`avgrensStrom`). Abort is quiet:
  «Stoppet», never `feil`. A thrown error's own message never reaches the user.
- The app owns its data: the bar never adds or drops a context chip, never writes to the document, and the inline card
  calls `godta` or an extra action's `kjor` only when the user presses it.
- `kjerne/` imports only itself, `klosser/` no format, and a format no other format (`test/lag.test.ts`). None of them
  imports `ai`, `@ai-sdk/*`, `next/*` or `server/`, and `kjerne` and `bar/stream` reach no React
  (`test/bar-framework-free.test.ts`).
- A shared part has no text of its own: the format gives every one (`klosser/tekster.ts`).
- Styles use only the tokens in `BAR_TOKENS`: no literal colours, fonts or radii, no fallback in `var()`, no token
  defined in a package stylesheet (`test/bar-design.test.ts`, `test/panel-design.test.ts`, `test/lese-design.test.ts`).
- The panel is for visitors: it tells the site what happened and never what was written, keeps a conversation in the tab
  only, leaves nothing for a visitor who asked nothing, and never sends the page's query or hash, not as a referrer
  either (`test/panel.test.tsx`, `test/send-fra-rute.test.ts`).
- A chart draws only numbers from a tool's own answer: the model names columns, never values, and nothing is added up
  (`test/graf.test.ts`, `docs/graf.md`).
- The reading format never changes the document, puts the marked text into the words the model reads, and tells the site
  what happened, never what was written (`test/lese.test.tsx`).
- `sendFraRute` shows no text of the server's about an error: the format's are in the visitor's language.
- The thread is not a live region (the answer would be read again on every chunk); the status region says the status
  and the finished answer once.
- Behind the bar's open sheet the inline card takes no focus, moves no page and does not open on ⌘J. One page lock
  (`data-cw-bar-las`) holds for any number of sheets.
- Hiding or unmounting the bar, a new conversation and a page change never abort a running answer when the bar has a
  store; only Stopp does (`avbruddArsak`). An event of one conversation never lands in another.
- The app stores earlier conversations and says who sees them; the bar draws the list, never deletes without asking, and
  never shows a thrown error's message (`test/historikk.test.tsx`).
- Every export of `./bar` stays (`test/kjerne-eksport.test.ts`); an existing assert is never weakened to make a change pass.

Checks: `npm run typecheck` (source and tests), `npm run lint`, `npm test` and `npm run probes` (every `demo/*-probe.mjs`,
in a real browser). `eslint-suppressions.json` holds old findings and only shrinks (`npx eslint . --prune-suppressions`). CI runs all
four, and a failure stops the publish. A layout or focus fix gets a probe: jsdom sees no layout.
