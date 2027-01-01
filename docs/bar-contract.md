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
  outcome is cleared); `leggTilTekst(tekst)` adds to it after a space (dictation); `fokuser()` does what ⌘J does (shows
  the thread or opens the mobile sheet, focuses the field); `apne()` opens it to read, without the keyboard;
  `stopp(samtaleId?)` stops the answer of that conversation, or of the one shown;
  `lukk()` does what Esc does (hides the thread or closes the mobile sheet) and is reported through
  `onApenEndret(false)`.
- `snarveier={false}`: the bar binds no `document` keys, neither ⌘J/Ctrl+J nor Esc. Default `true`. Enter and ⌘⏎ in
  the field are unchanged. Esc acts only when the focus is inside the bar. The ⌘J hint in the field shows only when `snarveier` is true (and never on mobile).
- `pille="innebygd"`: the mobile pill sits in normal flow at its container's full width, so the app can place it in
  its own bottom bar. Default `"fast"`: fixed over the page bottom. The sheet is the same either way.
- `onApenEndret(apen)`: called when the thread (desktop) or the sheet (mobile) opens or closes. Not on mount, and not
  for the close the mobile layout does right after mount.
- `onTekstEndret(tekst)`: called whenever the field's text changes: typing, `settTekst`, and the clear after a command
  runs or a question is sent.

The bar holds the latest callbacks, so the app need not memoize them.

A button the app draws inside the bar (a `data` part, a slot) with a class of its own keeps the app's look; one without
a class takes the bar's font and colour.

The bar is one format on a shared core ([lag.md](lag.md)). `./bar` imports nothing from `ai`, `@ai-sdk/*`, `next/*` or `server/` (`test/bar-framework-free.test.ts`), so an app
on `ai` 6 and an app on `ai` 7 can both import it. A route handler that only writes or reads the stream imports
`@nettsmed/chat-widget/bar/stream`, which has no React in its import graph. The widget (`.`) and `./server` stay on `ai ^6`; this contract does
not change what they claim.

## The thread's height, and closing and reopening

On a computer the thread takes at most about a third of the window (34 %, never under 180px), so the page it is about stays
in view. When there is more of it than that, the row over the thread has «Større» (72 %) and «Mindre». The choice holds until the
page is loaded again. `storreKnapp={false}` leaves «Større» out: the thread keeps the normal height and scrolls. Default
`true`. The phone's sheet has its own height and no such row.

On a computer ✕ (`lukk`) is always there, last in that row at the top right of the thread, with a mouse and on touch. It does
what Esc does, reported through `onApenEndret(false)`, and the focus lands in the field. A click in the field while the thread
is hidden and has turns shows the same thread again (`onApenEndret(true)`). Focus alone does not: Tab, or Esc putting the
focus back. Closing and reopening never stop a running answer, and keep the conversation and the text in the field.

An app never sets the thread's height in its own CSS. The texts are `storre` and `mindre`.

## A page of its own

`onEgenSide` adds «Åpne på egen side» to the row over the thread, for an app that has a page for its conversations. The bar
only tells the app; the app navigates.

On that page the same component is the conversation: `visning="side"`. The thread fills the room its parent gives it, with
the field under it, in one column of at most 720px, on every width. There is no pill, no sheet and nothing to close, and Esc
does nothing. The parent is a flex column with a height of its own. `tom` is what stands there while nothing is asked.

Keep the bar mounted in the app's shell and change only `visning`: a running answer then goes on when the bar becomes a page
and when it becomes a bar again.

## Earlier conversations

`historikk` gives the bar the user's earlier conversations. The package draws «Ny samtale» and the list; the app stores them
and decides who sees them.

```tsx
<AiBar
  historikk={{
    hent: (signal) => lesSamtaler(signal),      // [{ id, tittel, sist, sokbar? }], `sist` in ms
    apne: async (id) => settTraad(await lesSamtale(id)),
    ny: () => settTraad({ id: crypto.randomUUID(), turer: [] }),
    slett: (id) => slettSamtale(id),            // leave it out and nothing can be deleted
  }}
  …
/>
```

- **Where it is.** In the bar: a box over the field. On a phone: in the sheet, in place of the conversation. On a page: in
  place of the conversation, and from 1,100px beside it.
- **The list** is grouped (today, yesterday, last week, older) by the reader's own calendar. From six conversations it has a
  search, which reads the title and `sokbar`: put every question in `sokbar`, so a conversation is found by anything that was
  asked in it.
- **When it is read.** When it is opened, and again when a question is asked or answered while it shows. The rows from before
  stay while it is read.
- **Rejecting is how the app says no.** `hent`, `apne` and `slett` each have a text of the bar's; the thrown error's own
  message is never shown. `apne` resolves when the app has given the thread; only the last choice counts.
- **Deleting** asks first, in the row. When the app deletes the conversation that is shown, it also shows another.
- `apne` and `ny` can take the user away from a running answer. Give every thread an `id`, and the answer goes on where it
  was asked: with its own thread the app gets it in `onTraadEndret` under that `id`, and must not show it in place of the one
  the user chose. Only Stopp ends it.

## Answer text drawn by the app

The package draws an answer as markdown, where a link to any host can be clicked and an image becomes a link. An app
with a stricter rule for model text gives its own renderer:

```ts
type RenderTekst = (tekst: string, info: { tur: BarTur }) => ReactNode;
// AiBar prop, optional
renderTekst?: RenderTekst;
```

- It draws the text of every answer in the thread: while it streams (called again with the whole text so far on every
  chunk), finished, stopped, failed, and in a thread read from storage; on desktop and in the mobile sheet.
- The package's own renderer is then never run for an answer. What `renderTekst` returns is all that is drawn, also
  when it returns nothing: there is no fallback. The app is responsible for what its markup can load or link to.
- The caret, the status lines, the error line, «Stoppet», `data` parts and what a screen reader hears are the
  package's, as without the prop. The question is always plain text.
- `ChatWidget` and `AiInline` do not have it.

## The mobile sheet

- **Hide:** a drag down from the grabber, the head, or the thread when it is at its top. Let go at 96 px or more, or at
  0.55 px/ms or faster: it hides. An upward flick at 0.3 px/ms or faster keeps it. ✕, the scrim, Esc and `lukk()` hide it
  too. Hiding stops no answer, keeps the field's text and sends nothing. At the top of the thread the first pixel
  decides (the third on a control or in an area that scrolls sideways). If that touch turns up, the sheet scrolls the
  thread, without momentum on iOS.
- **Keyboard and zoom:** the sheet stands in the visible part of the page (`visualViewport`), head included. A change
  under 80 px, or a zoom, is not a keyboard. While someone types, a growth of 120 px or less is not followed, up to
  220 px in all: iOS 27 can report the height 100 px too tall. With less than 220 px over the keyboard (a phone on its
  side) the head is hidden, unless the focus is in it, so the field and Send have room; it is back when the keyboard
  goes. Text controls in the sheet, the app's too, are 16px: less makes iOS zoom. The sheet focuses a text field
  itself on a tap, so the first tap does not place the caret (it goes on where it was, or at the end of a kept draft);
  the next one does.
- **Turning the phone:** an open sheet stays a sheet until it closes, with its field, focus, text and running answer,
  also when the new width is over `mobilBredde`. Closed there, the bar takes the desktop form and no keyboard comes up.
  So a width query in the app (`useErMobil` too) is not the bar's form: a slot chosen by it goes away in the open sheet
  when the phone turns, with a recording in it. And the element the bar stands in must stay displayed while the sheet is
  open, also over `mobilBredde`: hidden with CSS, it hides the sheet and leaves the page locked.
- **Page behind:** locked while the sheet is open: `data-cw-bar-las` (`overflow: hidden`) on the element the window
  scrolls by (`<html>`, or `<body>` when `<html>` sets no overflow), gone on close. The page's place is held while the
  sheet is open, since iOS scrolls the page for its keyboard, at one place for each width of the page. After a new
  path (not a new query or hash) the page moves freely until the next touch. An app that scrolls the page itself does
  it after the sheet has closed. An inner scroller of the app's is not styled; the sheet and scrim stop the touches.
  Do not set `overflow` on `<html>` yourself while the sheet is open: a `<body>` with a height then jumps to its top.
- **Capsule:** with the sheet hidden, the pill shows an answer that runs, and one that ended until it is opened. It says
  the state in one word: `kapselJobber` with the clock («Jobber 0:12»), `kapselFerdig`, `kapselFeil`; with several
  running, `N` + `kapselFlere`. The question is in its accessible name («Ferdig: Hva er neste steg?»), cut at 40
  characters, and in the sheet; it is never in the capsule. The capsule is not capped at a share of the pill; it leaves
  the pill its ✦. When it is too wide for the pill the clock wraps out of it first, never the word, and a long
  `kapselJobber` is cut with an ellipsis. Beside a capsule the placeholder shows whole or not at all, by wrapping: there
  is no container, so a pill in a parent that shrinks to its content (`pille="innebygd"`) keeps the width its content
  gives it. A finished or failed answer is said once in a polite live region («Ferdig: …»); the running clock is not.
- **Pill text:** `tekster.mobilPille` is the pill's text and its accessible name. `tekster.mobilPilleKort` (optional) is
  shown instead on a screen under 360px, by CSS (both are in the markup, so nothing flashes). The pill's accessible name is
  `mobilPille` in every state and width.
- **Focus:** Tab stays in the open sheet. Focus the app moves elsewhere (its own popover) is left alone. On close the
  focus returns to the pill (the bar itself, if the phone lies on its side), unless the app has moved it.
- **Slots:** `feltVerktoy` (field row, before Send), `arkVenstre` and `arkHoyre` (head). Class `cw-bar-icon` gives a button
  the bar's look and size. The sheet and its slots unmount when it hides: keep state that must survive (a recording)
  in a component above the bar. A menu from a slot: call `lukk()` and open it, or draw it above the
  sheet's z-index (60).
- **`startforslag`:** chips in the sheet while the thread is empty. A tap fills the field and focuses it. They step aside
  for text the user wrote, and are hidden together with their label when a keyboard leaves no room for all of them (without one they scroll).
- **Known limits:**
  - iOS 27.2: after a turn both ways with the keyboard up, the page can show behind Safari's floating ✓ bar.
  - On the smallest iPhone the page can stand about 39 px off after the sheet closes with the phone on its side.
  - Going to and from the emoji keyboard moves the sheet, and back at the letters a strip of empty sheet can stay
    above the keys until the field loses the focus or the keyboard goes.
  - A window made wider with the sheet open keeps the sheet until it closes, on a computer too.

## Looks an app chooses

Props of `AiBar`, all off by default: a bar without them looks and behaves as before 0.32.0. An app that wants another look
uses these and never a rule of its own on a `cw-bar-` class, since those change without notice.

| Option | What it does |
|---|---|
| `arkFelt={{ radius, skygge }}` | The mobile sheet's field as one roomy box: no line over it, 44px tools and Send, round, on `--surface-sunk`. `radius` and `skygge` are CSS values of the app's (`var(--radius-float)`); without them the bar's own tokens. `arkFelt={{}}` is valid. With the phone on its side over a keyboard the sizes are the usual ones |
| `feltStart` | The app's control first in the field row, before the text («+»). In both forms, like `feltVerktoy` |
| `skjulTomSend` | No Send while there is nothing to send. Stop always shows |
| `opptak={{ tekst, rad }}` | The app records speech, see below |
| `pilleRom` | Room in px at the pill's right end; the pill's text (16px), icon and gap are a little smaller to make up for it. The app lays its own control (a mic) over it, beside the bar in the markup: a button never stands inside the pill's button. The capsule keeps clear of it too |
| `arkTom` | What stands in the sheet while the conversation is empty, in place of `startforslag`. Its box is a size container, so the app can fold it with `@container (max-height: …)` when a keyboard leaves little room |
| `traadKort={{}}` | On a computer the thread is a card that floats over the page, and the status pills float with it: the bar is never taller than its field, and the page shows beside the card. See below |
| `arkBunn` | The space under the sheet's field, a CSS length, while no keyboard is up. Default `env(safe-area-inset-bottom)` |
| `bevegelse="livlig"` | A button in the sheet, the app's too, shrinks under the finger (`data-trykt`; `data-trykk="mild"` on a wide row shrinks less), and the thread on a computer fades in. Nothing moves with reduced motion |

- **`opptak`:** while it is set, `tekst` stands over the field's own text (which holds the place, so give the field the same
  words with `settTekst`), and `rad` has a row of its own under it (on a phone on its side
  over a keyboard they share one row). `feltStart`, `feltVerktoy`, the key hint and Send are
  hidden, never unmounted; Stop stays for an answer that runs. The field cannot be typed in, and **Enter and ⌘⏎ do nothing
  in the bar**: half a sentence is never sent or run. The app decides when the recording is over, sets the final text with
  `settTekst` and takes `opptak` away. A reading of `feil` is drawn as a muted hint meanwhile,
  and one of `grep` without the keys. An app that takes Enter and ⌘⏎ itself (stop, then run) sets `taster: true`, and the keys stay. `tekst` is hidden from a
  screen reader, which has the field; `rad` is not, and says what state the recording is in. A focus on
  the control that started it moves to the first button in `rad` (Enter presses it, so never put «Discard» first), and from there back to the field (on the phone: the sheet).
- **`traadKort`:** not on a phone, nor with `visning="side"`. «Skjul, la den jobbe» stands in the row over the thread, not on a
  row of its own. `hode` is the app's first in that row (a title) and `verktoy` its buttons before the bar's. `skjult` stands in
  the card's place while the conversation is hidden, and tells how it goes: that conversation has no pill then. `radius` and `skygge` are CSS values of the app's; without them
  `--radius-block` and `--shadow-raised`. The card covers the end of the page, so `onHoyde` says how many px over the bar are
  covered (0 when nothing is): give the page that much more to scroll, and the same `scroll-padding-bottom`. The card stands
  12px in from the bar's edges and right on top of it. A bar on a surface of its own, with a frame, sets `innrykk` (px from
  the edges), `luft` (px between the two, counted in `onHoyde`) and `flate` (the card's background). No parent of the bar may clip it.
- **`mangler`** on a `feil` reading (§ The two functions): the command only lacks its rest. The hint is muted, not red. Enter
  does not run it.
- **`cw-bar-treff`:** a class for a small button of the app's in the sheet: it looks the same and is pressed in 44 by 44px
  around its middle. The button is made `position: relative`. Leave 44px between the middles of two of them.

## Context chips

`kontekstChip` is one slot for one node. For several items (rows the user marked) the app gives a list, and the bar
draws it:

```ts
type KontekstElement = { id: string; label: string; kort?: string };
// AiBar props, both optional
kontekstListe?: readonly KontekstElement[];
onFjernKontekst?: (id: string) => void;
```

- **The app owns the list.** To set, add or remove chips from outside, change `kontekstListe`. The bar never adds or
  drops an item by itself: ✕ and Backspace in an empty field only call `onFjernKontekst(id)` (the last item for
  Backspace; not for a held key, a composition or a modifier). A chip stays until the app takes it out. Without
  `onFjernKontekst` the chips have no ✕ and Backspace does nothing.
- **A short text.** `kort` (a reference such as «TSK-108») is what the chip shows instead of `label`, in the field and
  above the question in the thread. The whole `label` stays the chip's `title`, the name of its ✕ and what a screen
  reader hears. Two or more chips where one has `kort` get a row of their own above the field, so what is written keeps
  its width; one chip stays beside it while the text is one line. Without `kort` nothing changes.
- **A command and a question get the whole list.** `tolkKommando(tekst, kontekst, kontekstListe)` is called with a copy of the
  list as its third argument, so a command that applies to rows applies to the chips, through the app's own bulk path
  and undo. `send` gets `melding.kontekstListe`: a copy of the list as it stood at Enter. Both only when the app gave
  `kontekstListe`; otherwise `tolkKommando` has two arguments and the message has no such field, as before 0.20.
- **The thread shows what a question had.** The turn keeps the copy (`BarTur.kontekst`, absent without chips) and the
  thread draws it above the question (six, then «+N» with the rest in its title). A retry sends the same list. A
  question being answered keeps its chips whatever the app does to the list meanwhile, and a new conversation
  (`BarTraad.id`) keeps the list: it is the app's.
- **Layout.** The chips share the field's row on a computer (at most half of it) while the text is one line. A text that
  needs more lines beside them has the whole width, with the chip and the buttons in a row under it, and they come back
  when it is one line again. Two or more chips, and chips in a narrow bar, have a row of their own above the field. So do
  the sheet's. The field keeps at least 9rem, and 6rem in the lowest sheet (a phone on its side over the keyboard), where the chips have 30% of the row and the field and the tools must all fit a 320px phone. One row of chips shows as many as fit, in order, and at least the first (it
  shrinks to what is left, its label ends in an ellipsis and the `title` holds the whole text); the rest fold into
  «+N», which opens all of them wrapped above the field: three rows in the field and in the sheet, two over a
  keyboard, and never more rows than the sheet has room for (at least one, so a phone on its side keeps the field in
  view). The rest scrolls, and a shadow on the edge says there is more above or below. A button with an arrow and the
  number of chips stands beside the box, outside what scrolls, and closes it again; the focus follows the toggle. A
  chip added while folded flashes the «+N».
- **A held key.** A repeated Enter in the field never sends or runs a command, and a repeated Enter or Space on a ✕
  or «+N» is ignored: the first press acts. A press that began on a button never sends.
- **Focus and touch.** After a ✕ the focus goes to the next chip's ✕, else the one before, else the «+N», else the
  field. If the field has the focus (a keyboard is up) it keeps it: a tap on ✕ moves nothing. After a touch with the
  field not focused the composer takes the focus, so no keyboard comes up. The ✕ is 26px tall in the field and 36px or
  more in the sheet; «+N» 44px.
- **Screen readers.** The list is `role="list"` named `kontekstTittel`; each ✕ is named `kontekstFjern` with `{label}`;
  «+N» is a button with `aria-expanded` and `aria-controls`, named `kontekstFlere` (default «+{n}, vis {n} til»: it
  contains the visible text); the closing arrow is named `kontekstFaerre` (default «Vis færre, {n} totalt») and shows
  the number. A polite status line (one `role="status"` node that stays; only the text in it is new) says what changed in the list, from the app too: «Lagt til …», «Fjernet …», «3 lagt til».
  Nothing is said on the first render.
- **Motion.** A new chip fades from `--primary-soft` over 1.2 s. With `prefers-reduced-motion` nothing moves: the
  chip keeps the still mark for the same time.
- **Rows.** The app marks its own row elements, and bar.css draws the rest, so the app adds no CSS for it:

```tsx
const rad = useKontekstRad(kontekstListe);          // from `@nettsmed/chat-widget/bar`
const tast = useKontekstTast();                     // «⌘E» on a Mac, «Ctrl+E» elsewhere; «Ctrl+E» when server-rendered
<div {...rad(id)} aria-keyshortcuts={tast === "⌘E" ? "Meta+E" : "Control+E"}>   {/* data-cw-rad, data-valgt, … */}
  …<KontekstTast valgt={valgt} />                   {/* the same key, on hover and focus, never on touch */}
</div>
```

  **The key (decided rule).** The app binds it, and `erKontekstTast(event)` from `@nettsmed/chat-widget/bar` is the
  rule, so every app gets it the same: ⌘E on a Mac and Ctrl+E elsewhere (Ctrl+E is «end of line» on a Mac, so it is
  not taken there); never a repeat (`event.repeat`) or a composition; no other modifier; and not while another text
  field, a contenteditable or a rename has the focus (a checkbox, radio, range or button is no text field; the real
  target is read from `event.composedPath()[0]`, so a field in a shadow root counts). The bar's own field is the exception: the focus goes there after
  the first press, and the next row must still be addable. The app then picks the row (under the pointer, else the
  focused one), adds or removes it in `kontekstListe` and calls `preventDefault()`.

```ts
useEffect(() => {
  const tast = (e: KeyboardEvent) => {
    if (!erKontekstTast(e)) return;
    const id = radUnderPeker() ?? radMedFokus();
    if (id) { e.preventDefault(); veksle(id); }
  };
  document.addEventListener("keydown", tast);
  return () => document.removeEventListener("keydown", tast);
}, []);
```

  `KontekstTast` reads its texts from the `tekster` prop (`<KontekstTast tekster={tekster} />`): pass the same
  object as to `AiBar` to translate «fjern». Ids in `kontekstListe` must be unique.

  `data-blink` is on the row for 1.2 s after it became a chip. The key is the app's: `KontekstTast` only draws text
  (`tast` changes it) and the app binds the keydown, picks the row (the one under the pointer, else the focused one)
  and adds or removes it in `kontekstListe`.

## Several conversations

Give each thread an `id` (`BarTraad.id`) from its first render and never change it. One answer can run per
conversation, and showing another one does not stop it. Then:

- `onTraadEndret(traad)` can report a conversation that is not shown. Store by `traad.id`; do not show it.
- To list status, read the last turn's `tilstand`: `venter` or `strommer` runs, `ferdig` and `feil` have ended. What is
  read is the app's to keep (`onApenEndret` and the `id` shown).
- `onVelgSamtale(id)`: the capsule was tapped for a conversation that is not shown. Pass it as `traad`.
- New conversation: pass `{ id: <new>, turer: [] }`, then `fokuser()`. Open an old one: pass it, then `apne()`.
- Delete one: `stopp(id)` first, else its running answer reports it back and the capsule keeps showing it.
- Read from storage: pass each thread through `ryddTraad`, so one cut off by a reload is not listed as running.
- Do not edit a thread that runs while it is not shown: the bar's own copy is the newest.
- Do not switch with React's `key`: a remount aborts every running answer.

Without `id` the bar has one conversation, as before 0.17.

## Background conversations

For an app whose server finishes answers on its own: the bar shows them, and can take them back after a reload. The
state lives in a **store** above the bar, so hiding, unmounting or changing the page never stops a job. Without a store
the bar works as in § Several conversations, unchanged. Everything below is optional (0.23).

```ts
type SamtaleStatus = "kjorer" | "ferdig" | "feil" | "stoppet";     // running | done | failed | stopped
type Samtale = {
  id: string;
  tittel: string;        // the first question, one line (the app may hand back its own)
  status: SamtaleStatus; // read from the last turn: venter/strommer = kjorer
  lest: boolean;         // false: it ended while not on screen, and has not been shown since
  start: number;         // epoch ms of the last question
  traad: BarTraad;       // the thread (BarTur's are plain data, as before)
};

const lager = lagSamtaleLager({ onStopp, onApnet, onLest, onMistet });   // `@nettsmed/chat-widget/bar`, no React
<SamtaleLeverandor lager={lager}> …pages… </SamtaleLeverandor>           // above every layout that has an AiBar
<AiBar send={send} … />                                                  // takes the store from the provider, or `samtaler={lager}`
```

**The store** (`SamtaleLager`; `lager.les()` is the snapshot `{ samtaler, valgt, apen }`, with `apen` true while the mobile sheet
is open; `lager.abonner(fn)` listens, `lager.abonnerVarsel(fn)` hears each toast). The bar does `sporr`, `provIgjen`, `settApen`
and `settSynlig` itself; the app does the rest:

| Call | Does |
|---|---|
| `ny()` | A new empty conversation, shown. Any answer that runs goes on. Returns the id. |
| `velg(id)` | Shows that conversation. It is read from now on if the bar is open. |
| `apne(id)` | `velg`, and opens the thread or sheet. For a history list. |
| `stopp(id)` | Stopp: ends that conversation's running answer as «stoppet». |
| `fjern(id)` | `stopp` and forget. |
| `leggInn(samtaler)` | The app hands back conversations (after a reload, a poll, a change in another tab). |
| `merkLest(id)` | Read. |
| `avslutt()` | Tears down: aborts every stream with `avmontert`. The package never calls it; for tests and a page that really ends. |

- **Events by conversation.** `send` is called with the conversation it is for, so the events of one conversation
  land in that conversation only: `BarUtsending` gets `samtaleId`, `turId` (the message) and `jobbId` (one per
  question), set only with a store. A stream belongs to its turn: nothing it yields reaches another conversation, also
  when the user has gone to another one.
- **Stopp is the only end.** Hiding the thread or sheet, `ny()`, `velg`, unmounting the bar and changing the page abort
  nothing. `signal` is aborted only by Stopp (and by `avslutt()`), and `signal.reason` says which:
  `avbruddArsak(signal)` is `"stopp"` or `"avmontert"` (`undefined` while not aborted). The reason is an `Error` named
  `AbortError`, so `fetch` rejects with it and the stream ends quiet. An app that keeps its job on the server stops it
  on `"stopp"` and leaves it on `"avmontert"`. Without a store (§ Several conversations) an unmounting bar still
  aborts with `"avmontert"`; Stopp gives `"stopp"` there too.
- **Stopp without a stream.** A job this tab follows without a stream (handed back after a reload, or a stream that
  was lost) is stopped by `stopp(id)` as well: `onStopp({ samtaleId, turId, jobbId? })` is called, only then (with a stream the
  signal carries it). The app stops the job on the server; the turn shows «stoppet» at once.
- **A lost connection.** A stream that ends or throws without an end event, and was not aborted, is a failed turn
  as before; so is an `AbortError` the bar did not cause (a cut `fetch`) unless `onMistet` is given. With
  `onMistet({ samtaleId, turId, jobbId? })` given neither is a failure: the turn stays running without a stream, and the
  app polls and hands the answer back (`leggInn`). `jobbId` is the one `send` was given for a question asked here, or
  the one the app handed in with `jobbTilSamtale`; absent when the app gave none.
- **Handing back.** `leggInn` takes conversations as the server has them, one entry per **job** is fine: entries with
  the same conversation `id` are merged **per turn id**. A turn the entry has replaces ours by the rule below; a turn it
  does not mention stays (nothing is ever removed by a hand-in, so a poll with only the last job loses nothing); a turn
  we do not have comes in by its `start`, so the order is the same whichever job is handed in first (newest first
  works). The title is the app's `tittel` if it gave one, else the first question of the thread. `start` of the
  conversation is the latest. A running copy without text, data or status lines does not wipe what is on screen.
  For a conversation with a running stream here the bar's copy is the newest and the handed one is ignored; a turn we
  hold finished stays finished if the copy shows it running. One that was running and comes back ended, while not on
  screen, is news like any other (toast, not read). `lest` absent: ours, else `true` (an unknown read state is not news,
  so old history is not unread; the mark below is a separate thing). A conversation that is not in the list any
  more is not dropped; `fjern(id)` does that (and a shown one is no longer shown). A conversation with no turns is not
  running. **Not read is per turn:** a conversation is unread if any finished turn is unread. `lest: true` on an entry reads
  that entry's turns, `lest: false` leaves its ended turns unread unless we already hold them read (an older poll that
  repeats what the user has read changes nothing), so the entries of a conversation can come in any order and twice.
  **Two jobs for one turn** (a retry): the newest by `start` decides, never the order (jobs are told apart by `jobbId`, or
  by `start` when neither has one). Reading needs a visible tab: a hidden tab reads nothing and tells the server
  nothing; the shown conversation is read, and `onLest` called once, when the tab is visible again. The hold mark stays.
  **The app must store and return the `jobbId` that `send` was given** (`BarUtsending.jobbId`), on every job it hands back.
  Two clocks are in play: the bar stamps a turn's `start` with the browser's clock, the app's job has the server's
  `createdAt`. They differ by seconds (skew, a laptop clock set wrong), so `start` alone cannot tell which of two jobs for
  one turn is the newer, nor whether a handed-in job is the one the bar started or an older retry of it. With `jobbId` on
  both sides the bar knows which job is which; without it, it has to guess from the two clocks, and a skewed clock lets
  an old job overwrite the answer of the retry. A job that carries no `jobbId` while the local turn has one is taken as
  the same job.
  The chips the question was sent with, its `jobbId` and `start` are kept when the copy lacks them, so «Prøv igjen»
  sends what was sent first. The recipe, as written:

  ```ts
  lager.leggInn(jobber.map((j) => jobbTilSamtale({
    id: j.conversationId,   // the conversation: every job of it carries the same id
    turId: j.messageId,     // the turn: one per question
    jobbId: j.jobId,        // store what send was given and return it here: it tells two jobs of one turn apart
    sporsmal: j.question, status: j.state, // "running" | "done" | "failed" | "stopped"
    tekst: j.text, data: j.parts, feil: j.error, nestenKommando: j.suggestOnly, start: j.createdAt, lest: j.read,
  })));
  ```

  `jobbTilSamtale({ id, turId, jobbId?, tittel?, sporsmal, status, tekst?, data?, feil?, nestenKommando?, start, lest? })`.
- **On screen** means: shown conversation, with the thread (desktop) or the sheet (mobile) open, in a mounted bar, **and
  the browser tab is visible** (`document.visibilityState` is not `hidden`). What is suggested while the user is away waits
  for «Kjør»: an answer that ends in a hidden tab is held, unread and gives the toast; one that ends after the tab came
  back is not held. Coming back marks the shown conversation read (the badge); the hold mark stays. Store mode only; the
  single `traad` mode is unchanged.
- **Not read, and the hold mark.** Two things. `lest: false` is the badge: a turn that ends as `ferdig` or `feil` while its
  conversation is not on screen sets it, and it goes when the conversation is on screen (`onLest(id)`; also called when an
  answer ends on screen, so the server does not hand it back unread). `BarTur.ferdigUtenSyn`
  is the hold mark, decided by one rule that fails closed and asks about the content, not the turn (`avgjorTur`,
  bar/holdmerke.ts): **an action part (a `data` part) may act without a press only if it was in the answer this store showed
  on screen when the turn ended, or the app said `lest: true` explicitly on that hand-in. In every other case the turn gets
  `ferdigUtenSyn`.** So:
  - an ended turn handed in for the first time is held unless `lest` is `true`;
  - a turn that failed on screen and later comes back finished (a lost connection, then a poll) is decided like a turn
    that ends now: held unless the conversation is on screen as the copy arrives, or `lest` is `true`;
  - a turn we saw end on screen stays unmarked only while the copy's `data` parts are the same as ours (by value, in
    order; a part that cannot be compared counts as different). Other or more parts, while not on screen, hold it;
  - a turn the user stopped stays stopped: a later `done` or `failed` copy brings its text but neither its state nor its
    `data` parts, so no new action comes in.
  - the mark is one expression: any copy that is not running is held unless (a) we take nothing new from it, (b) `lest` is
    `true`, (c) we had the turn and the conversation is on screen now, or (d) we had it ended or stopped, unmarked, and its
    `data` parts equal ours. A stopped copy that carries parts is therefore held, from nothing, from running or from stopped
    (where our own parts stay). A new state is held by default.
  - every **local** end passes one place: done, failed, stopped (Stopp) and aborted (an `AbortError` from `send`) while
    the conversation is not on screen give the mark; only done and failed give the toast and the badge.
  A late event of a stream that was stopped or failed changes nothing: an ended turn takes no more events.
- **Busy** is one thing: the conversation's last turn has not ended. `sporr` returns `false` only then, and the bar then
  keeps the typed question in the field (`BarSamtale.sporr` returns whether it was taken). A stream that is still
  closing after its end event is not busy.
- **The hold marks are never taken off.** `ferdigUtenSyn` is set by the package (and by an app that hands back a turn
  carrying it); `nestenKommando` is set by the reading that sent the turn (`jobbTilSamtale` takes it). Opening, reading,
  an explicit `lest: true` on a later hand-in, an older copy or a copy in any state keeps them; when two copies of one
  turn differ, either side saying «hold» wins. A retry is a new answer to the same question and starts without
  `ferdigUtenSyn` (`nestenKommando` stays). The marks are plain data in the thread: they survive a remount and storage.
  `RenderData` gets `info.ferdigUtenSyn` and `info.nestenKommando`: a suggestion card holds its action until the user
  presses it, and the app keeps its own mark of what was pressed.
- **The toast.** The same event gives the toast «Ferdig: {tittel}» with «Åpne» for 6 s (`feilet` for `feil`), in a
  polite region that stands before its text. «Åpne» is `apne(id)`. In an open phone sheet the toast sits under the sheet's header,
  never over the chips, the field or «Skjul, la den jobbe». After a press on «Åpne» or a status pill (which go away) the focus
  is in the field on the desktop and in the sheet on the phone. A turn that ends on screen gives none, and neither does the one the app's own hidden card tells about (`traadKort.skjult`).
- **Status pills (desktop).** Above the field: up to three, one per conversation that runs or ended unread and is not
  the one on screen: a dot while it runs, the title, the clock, and a ✓ when it is done (a ! when it failed), the ones that run first, then the newest first, so what just finished is not the one folded away. More fold into «+N»,
  which opens the rest in the same shape. A press is `apne(id)`. 44 px tall on touch.
- **The phone.** The capsule is as in § The mobile sheet, fed from the store; with more than one running it reads
  «N jobber». The stopped answer is not news.
- **Hide or stop.** While the shown answer runs the thread has «Skjul, la den jobbe» (hides the thread or the sheet,
  stops nothing) and the field has Stopp. Only Stopp ends it.
- **The shown conversation is the store's**, with the open state: a remount (another layout) shows the same conversation
  and an open sheet stays open; `onApenEndret(true)` is called at mount when the sheet starts open. Sending, clearing
  the chips or marks and a new `kontekstListe` never change which conversation is shown. `traad` and `onTraadEndret`
  are not used with a store.
- **The handle** (`AiBarHandle`) has `samtaleId()` (the one shown) and `kapsel()` (`{ tilstand: "jobber" | "ferdig" |
  "feil", antall } | null`, what the capsule shows).
- **Texts.** `skjulJobb` «Skjul, la den jobbe», `varselFerdig` «Ferdig: {tittel}», `varselFeil` «Feilet: {tittel}»,
  `varselApne` «Åpne», `pillerFlere` «+{n}, vis {n} til», `pillFerdig`, `pillFeil`, `pillJobber` (accessible names; the pill shows icons).
  Colours are the existing tokens: ✓ and the dot use `--primary`, ! uses `--danger`.

What an app with the server routes of a job (a POST that starts and streams NDJSON, a GET of the list, a GET of one,
a POST that stops) does: `send` posts with the three ids and reads the stream with `fraNdjson`, and stops the job on
`avbruddArsak(signal) === "stopp"`; on a lost stream `onMistet` starts a poll of the one job; on mount it GETs the list
and calls `lager.leggInn(jobber.map(jobbTilSamtale))`; `onStopp`, `onLest` and `onApnet` post what the server needs.
The app keeps no copy of the state.

## Exports

| Export | What |
|---|---|
| `@nettsmed/chat-widget/bar` | Types (`Tolking`, `GrepUtfall`, `BarMelding`, `BarUtsending`, `BarHendelse`, `KontekstElement`, `TolkKommando<K>`, `Send<K>`, `RenderData`, `RenderTekst`), `useKontekstRad`, `KontekstTast`, helpers `fraUiMeldingsDeler`, `tilNdjson`, `fraNdjson`, `avgrensStrom`, `erBarHendelse`, and `BAR_TOKENS` |
| `@nettsmed/chat-widget/bar/stream` | The stream helpers and types of the row above without the UI: `tilNdjson`, `fraNdjson`, `fraUiMeldingsDeler`, `avgrensStrom`, `erBarHendelse`, `erSlutt`, `BAR_TOKENS`. Reaches no React, `react-markdown` or CSS (`test/bar-framework-free.test.ts`): for a route handler or a server action |
| `@nettsmed/chat-widget/bar/kontrakt-test` | `barKontrakt` and `barTokens` for the app's own vitest run (needs `vitest`) |
| `@nettsmed/chat-widget/bar` (inline) | `AiInline`, its types (`InlineMarkering<M>`, `InlineHandling`, `InlineSend<M>`, `InlineUtfall` …), `FRI_HANDLING`, `STANDARD_INLINE_TEKSTER`, `ordDiff` |
| `@nettsmed/chat-widget/bar.css` | The bar's stylesheet; reads the tokens below |

## The two functions

```ts
// K is the app's own context type. The bar passes it through and never reads it.
type Tolking =
  | { slag: "tom" }
  | { slag: "grep"; beskrivelse: string; kjor: () => Promise<GrepUtfall> } // runs without AI
  | { slag: "feil"; feil: string; mangler?: boolean }                       // a command with a bad argument, or one not whole yet; nothing is sent
  | { slag: "ai"; tekst: string; nestenKommando?: boolean };                // goes to send()

type GrepUtfall = { ok: true; melding?: string; angre?: () => Promise<void> } | { ok: false; feil: string };
type BarMelding = { rolle: "bruker" | "assistent"; tekst: string; id?: string };
type BarUtsending = { tekst: string; historikk: readonly BarMelding[]; kontekstListe?: readonly KontekstElement[] };

type TolkKommando<K> = (tekst: string, kontekst: K, kontekstListe?: readonly KontekstElement[]) => Tolking;
type Send<K> = (melding: BarUtsending, kontekst: K, signal: AbortSignal) => AsyncIterable<BarHendelse>;
```

Rules:

- `tolkKommando` is synchronous and pure. The bar calls it on every keystroke to draw the hint line, and never calls
  `kjor` before Enter. It writes nothing.
- Enter runs `kjor` on `grep`, shows the error on `feil`, and calls `send` on `ai`. ⌘⏎ calls `send` whatever the reading
  says. While the app records (`opptak`) neither key does anything. Prefixes that force AI («?», «/», «ai ») are the app's business inside `tolkKommando`.
- The error a command left in the hint line (`{ ok: false, feil }`) goes when the app's `kontekstListe` changes
  afterwards, since it was about the chips it ran on; a change the command made itself before it returned is not "afterwards". A receipt («Kjørt», with «Angre») stays until the next keystroke.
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

- `fraUiMeldingsDeler` puts a paragraph break between two text blocks (`text-start`), and only what is missing of it.
- A stream ends with exactly one `ferdig` or one `feil`, and it is the last event. The bar ignores anything after it
  (`avgrensStrom`).
- When `signal` aborts, the stream ends without `feil` and the bar shows «Stoppet». Ending means the iterator returns;
  rejecting with an error named `AbortError` (what `fetch` does) counts as a quiet stop too. The app must pass the
  signal on so the model call stops.
- An unknown `type`, or a known type without its fields, is ignored, so the format can grow.
- «Prøv igjen» on the last turn answers in place: `send` gets the same text, the turns before it as `historikk` and
  nothing else. On an older failed turn it asks again at the end of the thread, with the whole history (every finished
  turn); the failed turn stays as it was. A held Enter on the button asks once.
- A screen reader does not hear the thread, since a live thread reads the whole answer again on every chunk. A status
  region in the field row (always there, also before its first text) says the current status line («Tenker …» before
  the first) while an answer runs, and the finished answer once, as a new message each time, so two identical questions
  in a row are both announced. The region is not atomic, so a chip message is not read together with the last answer. A failed turn is the `role="alert"` of its error line. Another conversation shown, or a
  thread read from storage, is silent.
- A controlled thread (`traad`): a turn the bar has finished stays finished when the app hands back an older copy that
  still shows it running. Other turns that show `venter` or `strommer` with no stream behind them come back stopped,
  as before.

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
| `--surface`, `--surface-sunk` | composer and sheet; chips and hover |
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
  `hoved: true` makes it the first and filled button, before «Lukk».
- `renTekst`: how a text reads without its formatting. For showing only.
- `friSlag: "forklaring"`: an answer to the free field is an explanation, for a reader who has no text to change.
- `tegnForklaring(tekst)`: draws an explanation (markdown, links). `tekster.forbehold` is a line under it, for example that
  AI made it. An explanation that was stopped or cut keeps its text.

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
- Behind the bar's open mobile sheet the card stays out of the way: it takes no focus, scrolls no page and does not
  open on ⌘J while the sheet is open, so Enter can never accept a suggestion nobody sees. The sheet is told by the
  page lock it sets (`data-cw-bar-las`), and two sheets at once hold one lock until the last closes.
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

What the user gets: Enter accepts (or closes an explanation), a held Enter does not, and the repeats of a held Enter
or Esc after the card has closed never reach the app (a new press does); Esc stops, then closes, and in the line of an
extra action's field (also on its Send) it closes the field and not the card; Prøv igjen sends the same again. The
undo line stands for 8 seconds. An undo that is slow and finishes late never unprotects the line of a newer change whose
own undo still runs. The card's own keys (Esc, Enter,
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
