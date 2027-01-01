# Changelog

All notable changes to `@nettsmed/chat-widget`. Format: Keep a Changelog + SemVer.

## [Unreleased]

## [0.34.1] - 2027-01-01

### Changed
- A text of several lines has the whole width of the field also beside the buttons: the chip and the buttons stand in a
  row under it. Two or more chips, and chips in a narrow bar, keep their row above the text.
- The field draws no scrollbar. A long text still scrolls.

## [0.34.0] - 2027-01-01

### Added
- `traadKort`: `luft`, `innrykk` and `flate`, for a bar that stands on a surface of its own (intern): air between the bar and
  the card, the card's width and its background. Without them the card is as in 0.33.0.

### Changed
- Context chips in the field are smaller: 24px tall with 12px text (30px and 13px before). The sheet's are as they were.
- A text of several lines has the whole width of the field: the chips move to a row of their own above it, and back when
  the text is one line again (`data-flere-linjer`).
- `traadKort`: the status pills stand above the card, not between it and the field.

### Fixed
- `traadKort` with `skjult`: an answer that ends while its conversation is hidden is told once, by the app's own card. The
  toast «Ferdig: …» came over it as well.

## [0.33.0] - 2027-01-01

The conversation as a card over the page (AR-2218). Off by default: a bar without `traadKort` is unchanged. See
docs/bar-contract.md § Looks an app chooses.

### Added
- `traadKort`: on a computer the thread and the status pills float over the page, so the bar is never taller than its field.
  «Skjul, la den jobbe» stands in the row over the thread, with the app's own title and buttons (`hode`, `verktoy`). `skjult`
  stands in the card's place while the conversation is hidden, and `onHoyde` says how much of the page is covered.

### Fixed
- The server: the spend cap passes only promises to the background runner when it renews a counter's lifetime.

## [0.32.0] - 2026-12-27

Looks an app chooses (AR-1842) [TSK-22702], so that it needs no CSS of its own on the bar's classes. See
docs/bar-contract.md § Looks an app chooses. All are off by default: a bar that sets none of them is unchanged.

### Added
- `arkFelt`: the mobile sheet's field as one roomy box with 44px tools, and the app's corner and shadow.
- `feltStart`: the app's control first in the field row. `skjulTomSend`: no Send while there is nothing to send.
- `opptak`: while the app records, the words so far stand in the field and the app's controls under it. Enter and ⌘⏎ do
  nothing then, and the hint names no key unless the app takes them itself (`taster`).
- `pilleRom`: room at the pill's right end. `arkTom`: what stands in the sheet while the conversation is empty. `arkBunn`:
  the space under the sheet's field.
- `bevegelse="livlig"`: buttons in the sheet answer the finger, and the thread on a computer fades in.
- `Tolking`: `mangler` on `feil`, for a command that only lacks its rest: a muted hint.
- The class `cw-bar-treff`: 44px to press on a small button of the app's in the sheet.

## [0.31.1] - 2026-12-27

### Fixed
- The bar's field has a solid 2px focus ring in `--primary` around the composer. It had a 1px border and a faint glow, thinner
  than on every other control.

## [0.31.0] - 2026-12-25

Closing the bar's conversation with a mouse, and bringing it back (AR-1701) [TSK-22735]. See docs/bar-contract.md § The
thread's height, and closing and reopening. The phone's sheet and `visning="side"` are unchanged.

### Added
- The bar: `storreKnapp`. `false` leaves out «Større»; the thread keeps the normal height and scrolls. Default `true`.

### Changed
- The bar on a computer: ✕ is always there, last in the row over the thread, with a mouse too. It does what Esc does and
  leaves the focus in the field. It showed only on a screen without a mouse.
- The bar on a computer: a click in the field shows a hidden conversation again. Focus alone does not.

## [0.30.1] - 2026-12-23

### Fixed
- A link in an answer is underlined on every site. Where the site takes the underline off its own links, only a colour close
  to the text's told that it was a link. In all formats [TSK-22683].
- `Lesehjelp`, `GjestePanel`: the Back button does not bring back a conversation that was forgotten on the page after, such as
  at a log out. It was shown again, and kept again.

## [0.30.0] - 2026-12-23

The reading format on a page that learns who reads it after it is shown [TSK-22683]. See docs/lese.md § A reader who logs in.

### Added
- `Lesehjelp`: `eier`, an opaque id the conversation is kept under as well. When it comes, the panel stays as it is and
  the questions so far go with it; another owner gets a new panel.
- `Lesehjelp`: `spalte`, the text's own column, for a document that is wider than its text: the field stands over it.
- `LesehjelpHandle.glem()`: forgets the conversation, here and in the tab, for a site's log out.

### Fixed
- A screen reader hears a finished answer as words. It heard the markdown: «asterisk asterisk», the dashes of a table and the
  address of every link. In all formats.
- The field at the foot steps aside while the card at the marked text is open. It could lie over the card's buttons.
- A link in an answer to an empty anchor (`<span id="pkt-3.3"></span>` before a heading) shows and focuses the heading. The
  mark was on the empty element, where nobody saw it.
- `./server` loads in a route bundled to CommonJS (esbuild `format: "cjs"`). It threw before the first request, also for an
  app that never uses OpenAI.

## [0.29.0] - 2026-12-23

Charts in an answer: one tool for every chat. See docs/graf.md. Nothing changes for an app that does not add it.

### Added
- `@nettsmed/chat-widget/graf`: `GRAF_VERKTOY` (the tool's name, description and JSON Schema) and `lagGrafKilder`, which
  draws the numbers another tool has already returned. The model chooses the columns and never writes a number.
- `@nettsmed/chat-widget/graf/react` with `Graf`, and `@nettsmed/chat-widget/graf.css`: lines and bars over time, bars for
  names, up to three series, light and dark from the bar's tokens, with keyboard reading and a table.
- The demo scenario «Grafer» and `demo/graf-probe.mjs`.

## [0.28.0] - 2026-12-23

The reading format, earlier conversations, and a bar that leaves more of the page in view [TSK-22683] (AR-1464). See
docs/lese.md and docs/bar-contract.md § The thread's height, § A page of its own and § Earlier conversations.

### Added
- `@nettsmed/chat-widget/lese` with `Lesehjelp`, and `@nettsmed/chat-widget/lese.css`: a field at the foot of a document, the
  answer about marked text in a card by the text, and a panel to ask on in. `LESE_NORSK` and `LESE_ENGELSK` hold the
  common texts. The marked text goes into the words of the question, so a route needs nothing new.
- The bar: `historikk`, the user's earlier conversations. «Ny samtale», and a list grouped by day with search in everything
  that was asked, where one can be opened or deleted. The app stores them.
- The bar: `visning="side"`, the conversation as a page, and `onEgenSide` for the button that goes there. `tom` is what stands
  there before the first question.
- The bar: «Større» and «Mindre» over a long conversation.
- New texts with Norwegian defaults for all three.
- `AiInline`: `friSlag`, `tegnForklaring` and the text `forbehold`, and `hoved` on an `ekstra` action that is the first button.
- The demo page `/lese.html`, and the probes `lese`, `hoyde`, `side` and `historikk`.

### Changed
- **The bar's conversation is lower on a computer:** at most a third of the window (34 %), before it was half.
- The inline card, the visitor's conversation in the tab and their styles are shared parts (`klosser/inline/`,
  `klosser/gjest/`). `./bar` and `./panel` export the same names as before.
- An explanation in the inline card that was stopped or cut keeps its text.

## [0.27.1] - 2026-12-23

A context chip can be short. Nothing changes for an app that does not give `kort`.

### Added
- `KontekstElement.kort`: a short text (a reference) the chip shows instead of `label`. The whole name stays the chip's
  title and what a screen reader hears. Two or more such chips have a row of their own above the field, so the text
  being written keeps its width. See docs/bar-contract.md § Context chips.

## [0.27.0] - 2026-12-23

The guest panel: the second format on the shared core [TSK-22683] (AR-1443). See docs/panel.md. Nothing changes for an app
on `./bar`.

### Added
- `@nettsmed/chat-widget/panel` with `GjestePanel`, and `@nettsmed/chat-widget/panel.css`: a corner button that opens a
  conversation, a panel on a computer and the bar's sheet on a phone. The site gives a route, its tokens and every text;
  `PANEL_NORSK` and `PANEL_ENGELSK` hold the common ones.
- The conversation follows the visitor from page to page in the tab.
- The demo page `/panel.html` (two looks, two languages, five endings) and `demo/panel-probe.mjs`, which also runs in
  WebKit in CI.

### Changed
- The guard that brings a lost focus back into the bar is a shared part (`klosser/useFokusvakt.ts`).
- `sendFraRute` tells every error in the format's words. A spent cap, an error halfway and an answer cut before its first
  word showed the server's `errorMessage`, in the server's one language, and a spent cap looked like a finished answer. It
  also no longer sends the page's query as the referrer.
- What the status region said of one conversation is gone when another is shown, or when the thread was hidden.
- `@libsql/client` 0.18 is accepted beside 0.17: npm refused to install the package in an app that had moved on.

### Fixed
- `MessageText`: a phone number (`tel:`) can be pressed and stays in the tab. The address was dropped, and the link opened
  the page again. A link whose address is not allowed is now only its text.
- `MessageText` has `imageLabel` for the word «Bilde», which stood in Norwegian on every site.

## [0.26.0] - 2026-12-23

One core under every format [TSK-22683] (AR-1442). See docs/lag.md. Nothing changes for an app on `./bar`: the same
exports, the same markup and the same events.

### Added
- `@nettsmed/chat-widget/kjerne`: the stream, the conversation and the store without React or CSS, and `sendFraRute`, a
  ready `send` for a route made with `createChatHandler`: reads the SSE, stops with the signal, trims a long conversation
  to what the server takes, and never shows a cut answer as a whole one.
- `@nettsmed/chat-widget/kjerne/react`: `useSamtale`, `useStaINederst`, `useSvarMelding`.
- `fraUiMeldingsDeler`: `brutt` (the text when the source ends too early), `avkortet` (with it, an answer that is not
  whole ends in `feil`: cut at the length limit, stopped by a filter, or left with tools to run), `dataStatus` (a
  `data-*` part as a status line).
- `test/lag.test.ts` stops an import that goes the wrong way.

### Changed
- The files of `bar/` that are not the bar's own moved to `kjerne/` and `klosser/`. Only an import past the package's
  `exports` would notice, and those never worked.
- `verktoyStatus` that returns `undefined` gives no status line. It gave the tool's name, which is not for users.

## [0.25.0] - 2026-12-22

Caps on use and cost for a public chat [TSK-22707] (AR-1385, AR-1386). All new options are optional: a handler that sets
none answers as in 0.24.0. See README § Caps on use and cost.

### Added
- `maxOutputTokens`: the most the model may write per step. An answer cut before it had any text shows `errorMessage`.
- `visitorCap: { tenantKey, ipTokens, sessionTokens?, windowHours? }`: tokens per IP address and per chat session, 24
  hours from the first use. A new, empty or malformed session id does not get past the IP cap.
- `spendCap.monthlyTokens`: a cap for the calendar month (UTC) beside the daily one.
- `checkVisitorCap`, `recordVisitorUsage` and the types `VisitorCapOptions` and `Visitor` from `./server`.

### Fixed
- A turn the visitor leaves (closes the chat, presses Stopp) is counted. Nobody read the model's stream to its end, so
  the tokens were spent and never reached `spendCap`, PostHog, the log or `checkAnswer`. A model now finishes an answer
  nobody reads.
- A turn where a later step fails counts what the steps before it used. It counted nothing.

## [0.24.0] - 2026-12-22

Findings from the first apps with the bar [TSK-22683] (AR-1427). No prop or export changes.

### Added
- On a screen without a mouse at desktop width (a tablet) the open thread has a ✕ of 44px. Only Esc closed it before.
- `demo/svar-probe.mjs` and the demo scenario `?scenario=kode`.

### Fixed
- A button the app draws with a class of its own in a `data` part or a slot keeps its colour and font. The bar's reset
  stands outside any CSS layer, so it beat layered classes (Tailwind) and made a filled button unreadable. A button
  without a class still takes the bar's.
- `fraUiMeldingsDeler`: two text blocks in one answer (text, a tool, text) have a paragraph break between them. They
  were glued: «Lager grafen.Grafen under.» Only what is missing is added.
- A long code line in an answer wraps. It was cut at the edge and made the thread scroll sideways.

## [0.23.0] - 2026-12-22

Background conversations [TSK-22702]. All new props and exports are optional or additive: an app that gives no store sees
the same calls and the same bar as in 0.22.0. See docs/bar-contract.md § Background conversations.

### Added
- A conversation store above the bar: `lagSamtaleLager({ onStopp, onApnet, onLest, onMistet })`, `SamtaleLeverandor`
  and `useSamtaleLager`, or `AiBar`'s `samtaler` prop. Running answers, the shown conversation and the open sheet live in
  it, so hiding the bar, unmounting it or changing the page between layouts stops nothing.
- `Samtale` (`id`, `tittel`, `status` `kjorer | ferdig | feil | stoppet`, `lest`, `start`, `traad`), `leggInn` to hand
  conversations back after a reload, a poll or a change in another tab, and `jobbTilSamtale` for a job with the states
  `running | done | failed | stopped`.
- `send` gets `samtaleId`, `turId` and `jobbId` with a store; `avbruddArsak(signal)` tells Stopp (`"stopp"`) from a
  torn-down bar or store (`"avmontert"`). Hiding and unmounting abort nothing.
- Desktop: up to three status pills over the bar (dot, title, clock, then ✓), the rest in «+N» (running first, then the newest first); the toast «Ferdig: … Åpne»
  for 6 seconds when an answer ends off screen; the conversation is marked not read, the turn gets `ferdigUtenSyn`
  (also in `RenderData`'s `info`). Phone: the capsule reads «N jobber».  In the open phone sheet the thread starts below the toast.
- «Skjul, la den jobbe» under a running answer; only Stopp ends it.
- `onMistet`: a lost stream leaves the turn running while the app polls, instead of failing it.
- `AiBarHandle.samtaleId()` and `kapsel()`. `onApenEndret(true)` is called at mount when the sheet starts open (it does,
  with a store, after a remount).
- `BarTekster`: `skjulJobb`, `varselFerdig`, `varselFeil`, `varselApne`, `pillerTittel`, `pillJobber`, `pillFerdig`,
  `pillFeil`, `pillerFlere`, `pillerFaerre`.
- `leggInn` merges per turn id and never removes a turn it does not mention (one entry per job works, newest first too);
  `jobbTilSamtale` takes `jobbId` and `data`; `onStopp` and `onMistet` carry `jobbId`. `onLest` is also called when an answer
  ends on screen. «On screen» needs a visible browser tab (what is suggested while the user is away waits for «Kjør»).
  Every local end off screen (also Stopp and an aborted `send`) gives the hold mark. `BarSamtale.sporr` returns whether the
  question was taken, so a question that was not taken is never cleared from the field.
- Read follows the same rule as the hold mark (a visible tab); «not read» is kept per turn, so the jobs of one
  conversation can be handed in in any order; the newest job of a turn decides.
- Demo: `?jobber=1|3|5` (and `&ferdig=1`) runs the bar on a store; `demo/bakgrunn-probe.mjs`.

### Changed
- With a store, a toast in an open phone sheet sits under the sheet's header (it covered the chips and «Skjul, la den
  jobbe»); on the desktop the focus goes to the field after a press on a status pill or «Åpne».
- «Prøv igjen» stops only a held Enter or Space; a held Tab, arrow or PageDown goes through. With a store, the live status
  region says nothing for a thread that is hidden.
- An unmounting bar without a store aborts with the reason `"avmontert"`, and Stopp with `"stopp"` (the behaviour is the
  same, the reason is new).

### Fixed
- Context chips: the chips that fold into «+N» are measured with their `hidden` attribute off. An app's CSS reset that
  makes `[hidden]` `display: none !important` (Tailwind's) made them measure 0 wide, so too many chips were shown and
  squeezed to «T…» with their ✕ over the next chip. This was in 0.21.0 too. `demo/brikker-probe.mjs`, `?lange=N`.
- The desktop toast stands above the open thread, no longer over its last lines or a proposal's buttons.
- «Åpne» in the toast with the phone's sheet already open puts the focus in the sheet (it was on the body).
- An inline card opened in the handler that closes the sheet gets its focus and scroll (the sheet's page lock is
  released in a layout effect cleanup).

## [0.22.0] - 2026-12-22

One new optional prop [TSK-22712]: an app that does not give it sees the same bar as in 0.21.1.

### Added
- `renderTekst(tekst, { tur })` on `AiBar` (type `RenderTekst`): the app draws the answer's text itself, in every state
  and in the mobile sheet. The package's markdown is then never run for an answer, so no link or image of its own can
  appear. See docs/bar-contract.md § Answer text drawn by the app. `ChatWidget` and `AiInline` are unchanged.

## [0.21.1] - 2026-12-22

### Fixed
- The field no longer shows a scrollbar beside text that fits. A line is 22.4px and the measured height a whole number,
  so at some zoom levels one line was a fraction taller than its field, and a computer with classic scrollbars (a Mac
  with a mouse, Windows) drew one. It scrolls only when the text is taller than the highest field.
  `demo/felt-probe.mjs` measures it at ten zoom levels.

## [0.21.0] - 2026-12-22

Review findings of the context chips and the inline card [TSK-22702]. What `send` gets for the last turn is unchanged,
and no command runs before Enter. See docs/bar-contract.md (§ The stream, § The inline card, § Exports).

### Added
- `@nettsmed/chat-widget/bar/stream`: the stream helpers (`tilNdjson`, `fraNdjson`, `fraUiMeldingsDeler`,
  `avgrensStrom`, `erBarHendelse`, `erSlutt`) and the types, with no React, `react-markdown` or CSS in their imports.
  `./bar` exports the same.
- A short `## Invariants` section in AGENTS.md, from docs/bar-contract.md.
- Tests for Send on a command, `erstatt`, `renderData`, «Nytt svar», the pill and the sheet, and a thrown `kjor` message.

### Fixed
- A screen reader no longer hears the whole answer again on every chunk: the thread is not a live region. A status
  region in the field row (always in the page) says the status while an answer runs and the finished answer once, also
  for two identical questions in a row.
- «Prøv igjen» on an older failed turn asks again at the end of the thread with the whole history; on the last turn it
  answers in place, as before.
- A controlled thread keeps a finished turn finished when the app hands back an older copy after the stream ended.
- The inline card takes no focus, scrolls no page and does not open on ⌘J while the bar's sheet is open: Enter could
  accept a suggestion nobody saw.
- The repeats of a key held down (Enter, Esc) after the card closes no longer reach the app.
- Closing one of two open sheets no longer removes the page lock the other needs.
- A slow undo that finishes late no longer unprotects the line of a newer change whose undo still runs.
- Esc on Send in «Be om endring» goes back one step and does not close the card.
- An error left in the hint line by a command is cleared when the chips change afterwards.
- With a draft kept over a closed bar, the caret stands after the text when the focus goes to the field after the last
  chip was removed. A caret the user put in the field himself stays where it was.
- A command that changes the chips and then fails keeps its error in the hint line; only a later change clears it.
- A chip message is no longer read together with the last answer (the status region is not atomic).
- A held Enter on «Prøv igjen» asks once.
- `.cw-bar-icon` is `position: relative`. The tag-guard job in CI has `permissions: contents: read`.

## [0.20.0] - 2026-12-22

All new props are optional [TSK-22702]: an app that gives none sees the same calls and the same bar as in 0.19.0. See docs/bar-contract.md § Context chips.

### Added
- Context chips: `kontekstListe` (`KontekstElement[]`: `{ id, label }`) and `onFjernKontekst(id)`. One chip per item, each with ✕ and the accessible name «Fjern {label}»; a new chip flashes once (a still mark with `prefers-reduced-motion`); chips that do not fit fold into «+N», which opens the rest; Backspace in an empty field asks for the last one to go. The app owns the list: the bar never adds or drops an item, so the chips always name what a command or a question is about. `kontekstChip` works as before.
- The full list goes to the app: `tolkKommando(tekst, kontekst, kontekstListe)` and `send({ tekst, historikk, kontekstListe })`, both only when the app gave `kontekstListe`. The turn keeps the list (`BarTur.kontekst`), the thread shows it above the question, and a retry sends the same list.
- For the app's own rows: `useKontekstRad(liste)` (the marks `data-cw-rad`, `data-valgt`, `data-blink`) and `KontekstTast` (the key hint, «⌘E» and «fjern» for a chosen row), both drawn by bar.css. Type `KontekstElement`, `RadMerke`.
- `BarTekster`: `kontekstTittel`, `kontekstFjern`, `kontekstFlere`, `kontekstFaerre`, `kontekstLagtTil`, `kontekstFjernet`, `kontekstFlereLagtTil`, `kontekstFlereFjernet`, `kontekstTastFjern`.
- `barKontrakt`: a `tolk` example can carry `kontekstListe`.

### Changed
- With chips the field has a minimum width of 9rem: chips and tools no longer squeeze it below that. A bar without
  `kontekstListe` is unchanged.
- A repeated Enter in the field never sends or runs a command (a held key that began on a ✕ or a suggestion moved the
  focus to the field); a repeated Enter or Space on a chip's ✕ or «+N» is ignored.
- «+N» names itself with the visible «+N» («+3, vis 3 til»); a tap on it, or on a ✕, does not take the focus from
  the field, so the keyboard stays up. A new status message is announced even when its text is the same as the last.
- Suggestions of an empty sheet are shown whole with their label, or hidden together when the body has no room.
  Opened chips wrap over the full width in whole rows, also on a phone on its side.
- The opened chip box takes at most the room the sheet has, in whole rows and at least one, so a phone on its side
  over a keyboard keeps the field in view (checked from 90 to 190px visible). A shadow on its edge says there is more
  to scroll to. The closing arrow stands outside the scrolling box, shows the number of chips and is named
  `kontekstFaerre` («Vis færre, {n} totalt»: the default text now has `{n}`); the focus follows the toggle.
- A held Enter no longer toggles the list through the focus moving between «+N» and the arrow; closing the list gives
  the focus to «+N» when it shows (else the field) and never leaves it on the body. A command typed over the opened
  list keeps the hint line in view: the box gives way, and closes when not even one row fits with the hint.
- `KontekstTast` shows «⌘E» on a Mac and «Ctrl+E» elsewhere when the app gives no `tast` (the server renders «Ctrl+E»);
  `useKontekstTast()` gives the same for `aria-keyshortcuts`. A slow removal no longer pulls the focus from a field
  the user went to meanwhile. With chips, the inline bar wraps the field below them in a narrow window instead of
  pushing Send out (the chips have a row of their own under 500px, and Send stays on the field's row). The edge of an
  opened box with more chips fades softly instead of showing a line; a folded row has no such mark.
- In a low sheet over a keyboard the chips no longer push the field and Send off a narrow phone (the narrow-bar row is
  for the inline bar only; the field's minimum is 6rem there). A chip that takes the focus after a removal and then
  folds into «+N» hands the focus to «+N».
- `erKontekstTast` returns false for a keydown without `key`. A slow removal of the last chip also leaves the focus
  alone. When the list closes itself with the focus on the arrow, the focus goes to «+N» or the field.
- The status line keeps its `role="status"` node: only the text inside it is replaced, so screen readers announce it.
- `erKontekstTast(event)`: the key rule for the app's rows (⌘E on a Mac, Ctrl+E elsewhere, no repeat, not in another
  text field; a checkbox, radio, range or button is no text field, and the target is read from `composedPath()`).
  `erMac()`.

## [0.19.0] - 2026-12-22

All new props are optional [TSK-22702]. See docs/bar-contract.md § The mobile sheet and § Several conversations.

### Added
- Mobile sheet: drag down to hide (grabber, head, or the thread at its top), and `visualViewport` lifts it over the keyboard. The thread stays at the bottom if it was there, else «Nytt svar» shows. Hiding never stops an answer.
- Status capsule in the pill while the sheet is hidden: «Jobber 0:12» while it runs, «Ferdig» with ✓ when done, «Feilet» with «!» when failed, until the sheet opens. It says the state in one word; the question (cut at 40 characters) is in its accessible name and in the sheet. When the capsule is too wide for its pill the clock wraps out first, never the word; a long `kapselJobber` is cut with an ellipsis. Beside a capsule the placeholder is whole or gone, so it is never cut to «S…». A finished or failed answer is also said once in a polite live region; the clock is not.
- `feltVerktoy` (the mic's slot in the field row), `arkVenstre` and `arkHoyre` (the sheet's head), `startforslag` (chips in an empty thread; a tap fills the field and sends nothing).
- `BarTraad.id`: the app can show another conversation while an answer runs; it goes on and `onTraadEndret` reports it by `id`. `onVelgSamtale(id)`: the capsule was tapped for a conversation that is not shown.
- `AiBarHandle.apne()` (open without the keyboard), `leggTilTekst(tekst)` (add dictated text) and `stopp(samtaleId?)`. Helper `ryddTraad(traad)`.
- `BarTekster`: `forslag`, `kapselJobber`, `kapselFerdig`, `kapselFeil`, `kapselFlere`, and the optional `mobilPilleKort`: a short pill text for a screen under 360px, swapped by CSS (both texts are in the markup, so nothing flashes). The pill's accessible name is `mobilPille` in every state and width, also when CSS hides its text beside a capsule. Type `Startforslag`.

### Changed
- Esc acts only when the focus is inside the bar, so closing the app's own popover leaves the thread open.
- The open sheet keeps Tab inside it and gives the focus back to the pill when it closes.
- An open sheet stays a sheet until it closes, also when the phone is turned past `mobilBredde`: the field, focus, text and running answer stay. Closed there, the bar takes the desktop form and no keyboard comes up. Two consequences for the app: a slot it chooses by width (`useErMobil` too) goes away in the open sheet at the turn, with a recording in it; and an element around the bar that CSS hides over the breakpoint hides the open sheet and leaves the page locked, so keep it displayed while the sheet is open.
- With less than 220 px over the keyboard, a phone on its side, the sheet's head gives its place to the field and Send.
- The open sheet locks the page behind it: the attribute `data-cw-bar-las` (`overflow: hidden` in bar.css) on `<html>`, or on `<body>` when `<html>` sets no overflow. The page's place is held while the sheet is open, also when iOS scrolls the page for its keyboard. An app that locks the page itself for the sheet must drop that, and one that scrolls the page does it after the sheet has closed.
- A placeholder that does not fit ends in an ellipsis. The visible one is `.cw-bar-placeholder`; styling `.cw-bar-field::placeholder` no longer shows.
- On a phone the context chip has its own row above the field, so neither is cut.
- The bar paints no background of its own. An app that lets content scroll under it gives it one, through its own wrapper. `--page` leaves the token list.
- `.cw-bar-pill` is now a button inside `.cw-bar-pill-shell`, which carries the border, shadow and position.

### Fixed
- The field stays above Safari's floating bar on iOS 27, which sometimes reports the visible height 100 px too tall.
- Opening the sheet with a kept draft puts the caret at the end of it, not at the start.
- A bar that unmounts reports its running answer as `stoppet` instead of leaving it as running.
- A phone no longer paints the desktop bar first, neither from the server's HTML nor for one frame in the browser.
- The other half of 0.16.1: sizes and colours declared for the bar's buttons apply too, and the app's own text controls in the sheet are 16px.
- The sheet stands in the visible part of the page, also when the page is already zoomed, and nothing shows between it and the keyboard.
- Scrolling the thread up with a finger now stops it from following the answer.
- The start suggestions and their label «Forslag» are shown whole or not at all: with a keyboard up and no room for all of them they are hidden together, and the sheet body clips, so they cannot stand over the hint line or show a label with its chips cut away.

## [0.18.0] - 2026-12-21

### Added
- `AiInline` from `@nettsmed/chat-widget/bar` [TSK-22702]: AI on marked text in any editor. A pill «Spør AI ⌘J», the app's actions with an optional second level and a free instruction, the answer as it streams with Stopp, removed and added words with Godta, Forkast and Prøv igjen, and «Endret i teksten · Angre» for 8 seconds. The card never writes to the document: it calls the app's `godta`, only after the user accepts. See `docs/bar-contract.md` § The inline card.
- On a phone the pill stands clear of the system's own menu (Copy, Paste), the card stays above the keyboard, and opening it clears the document's selection, so the app must mark the text itself. `onApenEndret(false, { fokus: false })` on close: focusing the editor would open the keyboard and move the page.
- The card's own keys (Esc, Enter, its ⌘J, the arrows it uses) stop at the card, also in an app whose React root is `document`: one Esc never closes both the card and the page behind it.
- `angre` can refuse with `{ ok: false, feil }`, and the undo line shows `feil`. A thrown error shows «Kunne ikke angre.», never its own message.
- `bunnOpptatt?: number` on `AiInline` [TSK-22702]: the px at the window's foot that the app's own bar covers. The pill stays above them, and never moves onto the marked text or the phone's own menu to do so; with no room for all three, or a bar as tall as the window, it stays where it would without the bar. With the keyboard up the limit is the higher of the keyboard's top and the bar's top, and a changed value places the pill again. On iOS Safari, where rects count from what shows, the bar's top moves up with the page's pan. Default 0 changes no placement.
- `ordDiff(gammel, ny)`: the word diff behind it, pure and without dependencies.
- `bar.css` imports `inline/inline.css`; it reads the same tokens, so apps change nothing.

## [0.16.1] - 2026-12-21

### Fixed
- The field renders at 16px again [TSK-22702]. A more specific `font: inherit` gave it the bar's 15px, so iOS zoomed the page when the field got focus and the sheet stood shifted, with its close button out of view.

## [0.16.0] - 2026-12-21

### Added
- `lukk(): void` on `AiBarHandle` [TSK-22690]: does what Esc does (hides the desktop thread, closes the mobile sheet) and is reported through `onApenEndret(false)`. Apps that never call it see no change.

## [0.15.0] - 2026-12-21

### Added
- `pille?: "fast" | "innebygd"` on `AiBar`, default `"fast"` [TSK-22690]: `"innebygd"` renders the mobile pill in normal flow at its container's full width (class `cw-bar-pill--innebygd`), so an app can place it in its own bottom bar. The sheet is unchanged.
- `onApenEndret?: (apen: boolean) => void` on `AiBar` [TSK-22690]: called when the thread (desktop) or sheet (mobile) opens or closes. Not on mount, and not for the close the mobile layout does right after mount.
- `onTekstEndret?: (tekst: string) => void` on `AiBar` [TSK-22690]: called whenever the field's text changes (typing, `settTekst`, the clear after a command or a send). The bar holds the latest callback, so the app need not memoize it.

### Changed
- The ⌘J hint in the field shows only when `snarveier` is true [TSK-22690]. With `snarveier={false}` the bar binds no ⌘J, so it no longer shows the key. Apps that pass none of the new props see no change.

## [0.14.0] - 2026-12-21

### Added
- `ref` on `AiBar` (React 19 ref-as-prop), typed `AiBarHandle` from `@nettsmed/chat-widget/bar` [TSK-22690]: `settTekst(tekst)` sets the field's text as typing would (hint read again, last outcome cleared) and `fokuser()` does what ⌘J does (shows the thread or opens the mobile sheet, focuses the field).
- `snarveier?: boolean` on `AiBar`, default `true` [TSK-22690]: `false` binds no `document` keys (neither ⌘J/Ctrl+J nor Esc), so the app can own them. Enter and ⌘⏎ in the field are unchanged.

## [0.13.0] - 2026-12-21

### Added
- Published to npm as `@nettsmed/chat-widget` [TSK-22690]: merging a PR that raises `version` in `package.json` publishes it from CI (trusted publishing, with provenance) and creates the tag `vX.Y.Z`. Git-tag pins keep working. See README § Releasing.
- The dashboard bar contract, `docs/bar-contract.md` [TSK-22690]: the two functions an app supplies (`tolkKommando`, `send`), the `BarHendelse` stream and its rules, and the token list. No bar UI yet.
- `@nettsmed/chat-widget/bar`: the contract types and the helpers `fraUiMeldingsDeler` (AI SDK UI message chunks → `BarHendelse`, by shape, for `ai` 6 and 7; a thrown error shows a generic text unless the app passes `feilTekst`), `tilNdjson`, `fraNdjson`, `avgrensStrom`, `erBarHendelse`, and `BAR_TOKENS`. Imports nothing from `ai`, `@ai-sdk/*`, `next/*` or `server/`.
- `@nettsmed/chat-widget/bar/kontrakt-test`: `barKontrakt` and `barTokens` register the contract as vitest tests in the app's own run.
- `@nettsmed/chat-widget/bar.css`: reads only the listed tokens and defines none.
- The bar UI, `AiBar` from `@nettsmed/chat-widget/bar` [TSK-22690]: the field with the app's context chip, Send and Stop; the hint line from `tolkKommando` (Enter runs `kjor` or calls `send`, ⌘⏎ always sends); the thread with status lines, streaming markdown, `erstatt`, `data` parts through `renderData`, «Stoppet» and «Prøv igjen»; stay-at-bottom with «Nytt svar»; ⌘J/Ctrl+J and Esc; a pill and near full-height sheet under 760 px. Every text is a prop (`tekster`, Norwegian defaults), and the thread can be controlled (`traad`, `onTraadEndret`).
- `AGENTS-block.md`: the bar's rules for an app's `AGENTS.md`.
- `npm run demo` and `npm run screenshots` (`demo/`): the bar in a fake app with the prototype's scenarios, screenshots at 1440 and 390 px in `docs/screenshots/`.

### Changed
- Peers the bar does not use are optional: `@ai-sdk/anthropic`, `@ai-sdk/react`, `@libsql/client`, `@upstash/ratelimit`, `@upstash/redis`, `ai`, `zod` (and the new `vitest`, for `./bar/kontrakt-test`). The ranges are unchanged; `.` and `./server` still need `ai ^6`. An npm app that relied on npm installing these peers for it must list the ones it uses in its own `dependencies` when it bumps.
- An app on `ai` 7 can install the package with pnpm and a `peerDependencyRules.allowedVersions` entry (see `docs/bar-contract.md` § Installing on `ai` 7). npm on `ai` 7 still fails with ERESOLVE.

## [0.12.0] - 2026-11-17

### Added
- `posthog.captureContent?: boolean` (default false): the `$ai_generation` event also carries `$ai_input` (the latest user message) and `$ai_output_choices` (the final assistant text), PII-masked and cut to 4000 chars. Never the system prompt, knowledge or tool output. Unset keeps the payload identical to v0.11.0.
- `maskPii(text)` exported from `/server`: masks emails, phone numbers, org numbers and long digit runs; leaves prices and years.

## [0.11.0] - 2026-11-16

### Added
- `createChatHandler` `posthog?: { apiKey, host?, tenant? }`: each finished assistant turn sends one server-side PostHog `$ai_generation` event (model, provider, token counts, latency, session id as trace id, tenant) for cost per conversation. No message content, no IP, no person profile. Fire-and-forget; failures go to `onStreamError`. Handlers without `posthog` are unchanged.

## [0.10.0] - 2026-11-10

### Added
- Additions only, no breaking changes: a handler that sets none of these behaves exactly as v0.9.2.
- `createChatHandler` `providerOptions?`: passed to `streamText({ providerOptions })` (e.g. `{ anthropic: { effort: "low", thinking: { type: "disabled" } } }`). Typed as the AI SDK's own provider options (`ChatProviderOptions`).
- `createChatHandler` `cacheTtl?: "5m" | "1h"`: sets `ttl` on the system-message cache breakpoint (Anthropic only). Unset keeps `{ type: "ephemeral" }` with no `ttl`.
- `prepareTurn` may return `model?` and `provider?` for that turn only.
- `AfterTurnContext` gains `model`, `provider`, `usage?` (`inputTokens`, `cachedInputTokens`, `outputTokens`, summed across steps), `firstTextMs?` and `totalMs`. New type `ChatTurnUsage`.

## [0.9.2] - 2026-11-07

### Security
- `MessageText` never loads images from model output. A markdown image (`![alt](url)`) renders as a link («Bilde: alt») the user has to click, with no `<img>` and no preload. An image URL in an answer could otherwise carry data out of the host app without any click (prompt injection through tool data).

## [0.9.1] - 2026-11-07

### Fixed
- Consumers with `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess` (e.g. nettsmed-plattform intern) no longer get type errors from the package sources: optional props accept `undefined` explicitly, optional headers are only passed when set, and indexed reads are guarded. The package's own `tsconfig.json` now enables both flags so this stays fixed.
- The optional `@ai-sdk/openai` peer no longer breaks Next.js (Turbopack/webpack) builds when it is not installed: the lazy `require` is marked as ignored for bundlers.
- `SmartTable` no longer computes a bar for a column without a numeric max.

## [0.9.0] - 2026-11-07

### Added
- `createChatHandler` `afterTurn?(ctx)` hook (backward compatible; omit it for v0.8.0 behavior). Runs after the model is done and before the stream closes, with `text`, `steps`, `toolCalls` (names only) and a `writer` that can emit `data-*` parts the client reads from `message.parts` (e.g. a plan awaiting approval). Stream order: model parts, `data-*` parts, `finish`. A throwing hook is logged, reported via `onStreamError`, and the stream still ends with `finish`. New types `AfterTurnContext` and `TurnStreamWriter` exported from `./server`.
- `MessageText` `autoLinks` prop: patterns in plain text become links (not inside code or existing links). `MessageText` `sameOriginTarget` prop (`"_self" | "_top"`): target for root-relative links (`/x`). `AutoLink` type exported from the package root.

## [0.8.0] - 2026-10-05

### Added
- Optional `createChatHandler` hooks (backward compatible; omit them for v0.7.x behavior):
  - `logMessages?: boolean | (info) => boolean` — skip Turso persistence (e.g. ephemeral sessions).
  - `provider?: "anthropic" | "openai"` — default remains Anthropic. `resolveChatModel(id, provider, apiKey?)` is exported. `@ai-sdk/openai` is an **optional** peer (`^3`).
  - `buildPageBlock?(page)` — second, uncached system message so page context does not bust the cached static prompt.
  - `prepareTurn?(ctx)` — extra uncached system block, extra response headers, and `disableSearchTool` (omits host `searchToolName`, default `"search"`). The engine has no search/routing implementation.
  - `checkAnswer?(text, ctx)` — post-answer check; reports via `onStreamError` / log; never mutates the stream.
  - `verifyRequest?(req, rawBody)` — reject unsigned bodies with 401. HMAC helper (`<timestamp>.<body>`, SHA-256) exported from `./server`.
- `RequestInfo` now includes `page`, `ip`, and optional `faq`.
- `redactPII` exported from `@nettsmed/chat-widget/server` (generic email + Norwegian phone redaction).

### Changed
- This GitHub repository is **public**. The package still ships as a git-tag dependency (`#vX.Y.Z`). Do not put tenant prompts, secrets, pricing, or customer data in this repo.

## [0.7.5] - 2026-09-21

### Added
- **Visible comment when the visitor sends the conversation.** On the «Send samtalen til oss» path the transcript shows a form: e-post if we do not already have one, and a short **Kommentar** (required). Submitting it continues the chat so `capture_lead` runs with `comment`, `visitor_message`, and `explicit_send: true` — the same fields Mailgun reads as «Kommentar fra besøker». An empty comment cannot be sent on that path.
- The form shows in two cases: the lead tool pauses in AI SDK `approval-requested` (human-in-the-loop; the visitor’s text is written onto that tool call before it is approved), or the model only asked in prose (no tool part yet). The prose path still posts an approved `tool-${leadToolName}` part so the server executes `capture_lead` instead of waiting for the model to ask again.
- Optional `ChatWidgetConfig.leadForm` overrides the Norwegian copy. A successful lead still renders the tool’s own confirmation; a refused explicit send shows the form again.

## [0.7.4] - 2026-09-19

### Added
- **«Søker …» while Jev routes to semantic search.** The transcript shows a live status for the in-flight turn when the chat Response carries `X-Jev-Route: semantic_search` — «Søker på nettsmed.no …» if the parent page host is nettsmed.no, otherwise «Søker …». Optional `ChatWidgetConfig.searchingLabel` overrides either line. The status sits in the same scroll container as the typing dots and clears when assistant text arrives or the stream finishes.
- `prompt_only`, `ask_clarify`, `off`, `error_fallback`, and an unknown route keep the existing typing dots («Skriver svar…»). The widget does not guess a search. `X-Jev-Route` is read from the Response as soon as `fetch` resolves (before the body is consumed). If that header is missing, a `data-jev-route` stream part (`{ route }` or a route string) is accepted instead.

## [0.7.3] - 2026-09-19

### Fixed
- **Streaming follow no longer dies on the first pin.** Instant `pinToBottom` cleared its ignore flag before Safari and mobile Chrome delivered the `scroll` event from `scrollTop = scrollHeight`. That event saw a mid-update box and set `stickToBottom` false, so `followIfStuck` no-oped for the rest of the stream (`src/scrollStickiness.ts`, wired in `ChatWidget`). Programmatic scroll events cannot clear stickiness: the ignore window stays up for two frames (then re-pins if the scrollport is not settled, with `scrollend` and a short cap), and a scroll with no user gesture is ignored even if that window already closed.
- A bare `pointerdown` on the transcript no longer pauses follow. Only a wheel or pointer/touch movement does. A lost `pointerup` cannot leave follow paused — the gesture settles on `scrollend` or a short timeout, without treating tokens that arrived during a tap as a scroll-up.

## [0.7.2] - 2026-09-19

### Fixed
- **The transcript follows a streaming answer only while the reader is near the bottom.** `ChatWidget` used to `scrollTo({ behavior: "smooth" })` on every message/status change, which fought itself mid-stream and yanked the viewport back if you scrolled up. Following is now instant and sticky (`src/scrollStickiness.ts`, wired to `scrollRef`). Scrolling up pauses it; «Hopp til siste» or returning near the bottom resumes it. A finished stream does not scroll you if you are mid-thread.

## [0.7.1] - 2026-07-30

### Fixed
- **An Upstash outage no longer takes the chat endpoint down.** `checkRateLimit`
  awaited `rl.limit()` unguarded, so an unreachable Redis (a deleted database
  gives `getaddrinfo ENOTFOUND`) rejected the whole POST handler — every request
  became a bare 500 with an empty body and the widget went silent. Upstash
  failures now degrade to the existing in-memory limiter, which still enforces a
  limit (the "never fails open" invariant is unchanged).
- Upstash client retries lowered from the SDK default (5, exponential backoff) to
  1, so a dead endpoint fails fast instead of adding seconds to every request.
- A 60s circuit breaker trips after 2 consecutive Upstash failures, so a dead
  Redis isn't re-dialed per request. One log line per outage window, not per
  request.
- `createChatHandler` wraps the pipeline: any unexpected throw is reported via
  `onStreamError` and answered with the tenant's `errorMessage` as a normal
  assistant turn, instead of a bare 500 the user sees as no response.

## [0.7.0] - 2026-06-25

### Added
- `widget.js` "Min side" passthrough: optional `data-minside` and `data-email`
  attributes are forwarded to the embed iframe URL (`&minside=…&email=…`). Lets a
  host with the minside-SSO bridge tell the embed to surface a Min side section
  (the SSO launch is handled parent-side via postMessage — no token crosses the
  iframe). Absent attributes are a no-op (backward compatible).

## [0.6.0] - 2026-06-25

### Added
- `widget.js` page-context passthrough: optional `data-screen` and `data-stack`
  attributes are forwarded to the embed iframe URL (`&screen=…&stack=…`). Lets a
  host that knows where the user is — e.g. a WordPress plugin reporting the
  current admin screen + active stack — drive screen-aware suggestions and
  answer weighting in the embed. Absent attributes are a no-op (backward
  compatible; existing consumers unaffected).

## [0.5.0] - 2026-06-18

### Added
- `./server` is now framework-agnostic — raw serverless (non-Next) hosts can consume the chat pipeline. Inject the host scheduler with `setBackgroundRunner(after)` (Next) or leave unset (fire-and-forget fallback).
- BYOK: `ChatHandlerConfig.apiKey` routes a tenant's traffic to its own Anthropic key (per-tenant billing). Omit for Nettsmed-managed default.
- Per-tenant daily token spend cap: `ChatHandlerConfig.spendCap = { tenantKey, dailyTokens }`. Over budget → graceful `errorMessage`, no model call. Fails closed.

### Changed
- `server/turso.ts` no longer imports `next/server`; uses the injectable `runBackground`.
- `next` removed from `peerDependencies` (now only needed by the React/`.` surface, not `./server`).

## [0.4.0] - 2026-06-15

### Fixed
- **Prompt caching now actually works.** Moved the Anthropic `cacheControl`
  ephemeral breakpoint from top-level `providerOptions` (a no-op for the system
  string) onto a `role:"system"` message in `messages`. The large stable system
  prompt is now cached → ~70% input-token reduction on repeat turns.

## [0.3.0] - 2026-06-15

### Added
- Accessibility: panel is `role="dialog"` (+ `aria-modal` when floating) and closes
  on **Escape**; message log is `role="log" aria-live="polite" aria-busy`; typing
  indicator announces "Skriver svar…" (sr-only); error banner is `role="alert"`.
  Screen readers can now follow the conversation. `.cw-sr-only` util + a
  `prefers-reduced-motion` block (WCAG 2.2.2) added to `styles.css`.
- `ChatHandlerConfig.getContent` is now optional (omit when content is baked into
  the prompt); a `getContent()` failure now calls `onStreamError` instead of
  silently answering ungrounded.

### Fixed
- Prefill confirmation no longer hangs on "Fyller inn skjemaet…" when no bridge is
  present on the page — it falls back (never falsely claims the form was filled).

## [0.2.0] - 2026-06-15

### Added
- **Site-bridge**: generic, config-driven capability for the chat iframe to
  prefill a host-page form (and scroll) WITHOUT naming a selector. The iframe
  sends only logical field keys; the parent (`public/site-bridge.js`) maps keys
  to selectors from `window.__SITE_BRIDGE_CONFIG__` (allowlist), origin-validated
  both directions, prefill-only (never submits), values via `.value` + length
  clamp. New `src/siteBridgeClient.ts` (iframe client with correlation ids +
  timeout). `ChatWidgetConfig.prefillToolName` opts a tenant in: when that tool
  returns `{action:"prefill", form, fields}`, the widget drives the bridge.
- Exports: `createBridgeClient`, `BridgeClient`, `BridgeResult`.

## [0.1.1] - 2026-06-14

### Added
- Same-site link handling: links to the parent site's host now open with
  `target="_top"` (navigate the parent) so the chat stays open and the
  conversation continues on the next page; external links keep `_blank`.
  Driven by a new `parentHost` (derived from `?ctx`) passed to `MessageText`.
- `ChatHandlerConfig.onStreamError` hook so the app can report stream/response
  errors (e.g. Sentry) without the package depending on any reporter.

### Changed
- `getClientIp` now prefers platform-set `x-real-ip` / `x-vercel-forwarded-for`
  (unspoofable) over client-appendable `x-forwarded-for` for rate-limit keying.

### Added
- Initial extraction of the shared Nettsmed chat widget from Solveig (superset)
  and Nora.
- `ChatWidget`, `MessageText`, `SmartTable` (data-bar tables), config-driven via
  `ChatWidgetConfig` with `--cw-*` CSS-variable theming.
- `@nettsmed/chat-widget/server`: `createChatHandler`, `createRevalidateHandler`,
  `checkRateLimit` (fail-closed), `logMessage` (Turso, GDPR purge, optional IP),
  `resolveAccessContext` seam.
- Parameterized `widget.js` loader (data-* driven) + `styles.css` (animations +
  scrollbar) + `site-bridge.js` skeleton.
