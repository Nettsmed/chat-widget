### AI bar

The dashboard AI bar is `AiBar` from `@nettsmed/chat-widget/bar` (`github:Nettsmed/chat-widget`). The contract is
`docs/bar-contract.md` in that package. Rules:

1. **One bar.** AI in the app goes through `AiBar`. No second composer, command bar or chat box of its own.
2. **Two functions.** The app supplies `tolkKommando(tekst, kontekst)` (synchronous, pure, never runs `kjor`) and
   `send(melding, kontekst, signal)` (yields `BarHendelse`, passes `signal` on to the model call).
3. **Commands wait for Enter.** Enter runs `kjor` on `grep`, sends on `ai`, shows the error on `feil`. ⌘⏎ always
   sends. A text the app reads as a command never reaches the model without ⌘⏎.
4. **Abort is quiet.** On abort `send` returns (or throws `AbortError`) without `feil`; the bar shows «Stoppet».
5. **No thrown message to the user.** A `feil` event's text is the app's choice; a thrown error shows a generic text.
6. **Tokens only.** Import `@nettsmed/chat-widget/bar.css` and define every token in the app's CSS; never style the
   bar with literal colours, fonts or radii.
7. **The app owns its data.** Context, storage of threads (`traad` + `onTraadEndret`) and access stay in the app.
8. **Drive the field through `ref`.** `ref.current.settTekst(tekst)`, `ref.current.fokuser()` and
   `ref.current.lukk()` (`AiBarHandle`); never write to the textarea. An app that owns ⌘J and Esc passes
   `snarveier={false}` and calls `fokuser()` itself.
9. **Listen, don't poll.** Read open state from `onApenEndret` and the field's text from `onTekstEndret`. An app with
   its own bottom bar passes `pille="innebygd"` and places the bar there.
10. **Fill the slots, never patch the CSS.** Mic in `feltVerktoy`, own buttons in `arkVenstre` and `arkHoyre`, start
    chips in `startforslag`, context items in `kontekstListe` (+ `onFjernKontekst`; the app owns the list, the bar
    never changes it, and a command gets it as `tolkKommando`'s third argument). Several conversations: give every thread an `id` and never remount the bar to switch.
11. **AI in a text editor is `AiInline`.** Never a second inline panel. The document changes only in `godta` and in an
    `ekstra` action's `kjor`; return `angre` from both.
12. **Own rule for links and images in answers?** Pass `renderTekst(tekst, { tur })` and draw the text with the app's own
    tested renderer. The package then draws no answer text itself. Never filter the text in `send` instead.
13. **Answers that run on the server: give the bar a store.** `lagSamtaleLager({ onStopp, onMistet, … })` once, and
    `<SamtaleLeverandor lager={lager}>` above every layout that has an `AiBar`. `send` gets `samtaleId`, `turId` and
    `jobbId`; stop the job on `avbruddArsak(signal) === "stopp"` and leave it on `"avmontert"`. After a reload hand the
    jobs back with `lager.leggInn(jobber.map(jobbTilSamtale))`; the app keeps no copy of the state. A card in an answer
    that ended off screen (`info.ferdigUtenSyn`) waits for the user's press.
14. **A page for the conversation is the same bar** with `visning="side"`, reached with `onEgenSide`. Keep it mounted in
    the shell and change only `visning`. The thread's height is the package's: never set it in the app.
    `storreKnapp={false}` leaves out «Større». ✕ over the thread and the click in the field that brings the conversation
    back are the package's too: add no close or open button of your own.
15. **Earlier conversations are `historikk`.** Never a list of the app's own. The app gives `hent`, `apne`, `ny` and
    `slett`, and its server checks on every one of them whose conversation it is.

Wire the contract test once (paths relative to the repo root):

```ts
// test/bar.test.ts
import { barKontrakt, barTokens } from "@nettsmed/chat-widget/bar/kontrakt-test";

barKontrakt({ tolkKommando, send, kontekst: () => testKontekst, eksempler: { tolk: [...], send: [...] } });
barTokens(["app/globals.css"]);
```

Mount it once per layout:

```tsx
import { AiBar } from "@nettsmed/chat-widget/bar";
import "@nettsmed/chat-widget/bar.css";

<AiBar tolkKommando={tolkKommando} send={send} kontekst={kontekst} kontekstChip={<Chip />} />
```

Needs `react`, `react-dom`, `react-markdown` and `remark-gfm`. In Next.js add `@nettsmed/chat-widget` to
`transpilePackages`.
