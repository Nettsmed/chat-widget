# Three layers

One package, three layers. A fix in a lower layer reaches every format in the next version.

| Layer | Folder | Holds | Knows |
|---|---|---|---|
| Core | `kjerne/` | the stream, one conversation (send, stop, retry, a cut connection), the store that keeps conversations, `sendFraRute` | nothing else: no React, no CSS, no `ai`, no server |
| Shared parts | `klosser/` | the thread, the field, Send and Stopp, the phone's sheet, the inline card (`klosser/inline/`), the list of earlier conversations (`klosser/historikk/`), a visitor's conversation in the tab (`klosser/gjest/`), staying at the bottom, what a screen reader hears, the tokens | the core |
| Formats | `bar/`, `panel/`, `lese/` | what makes one surface different: commands and context in the bar, the corner button and the greeting in the panel, the marked text and the field at the foot in the reading format | the core and the shared parts, never another format |

`test/lag.test.ts` holds the rule. `server/` stands beside them and is reached over HTTP only.

## Where does a change go?

- It is about the answer, the connection or what a turn is: `kjerne/`.
- Every surface would want it (focus, keyboard, scrolling, wording for a screen reader): `klosser/`.
- Only one surface wants it: its own folder.

A shared part gets its texts from the format and has no default of its own (`klosser/tekster.ts`), so a site in another
language never meets a Norwegian text it did not choose.

## Entries

| Import | For |
|---|---|
| `@nettsmed/chat-widget/kjerne` | the engine without a UI: a route handler, a script, or a surface of the app's own |
| `@nettsmed/chat-widget/kjerne/react` | the same as hooks: `useSamtale`, `useStaINederst`, `useSvarMelding` |
| `@nettsmed/chat-widget/bar`, `/bar/stream`, `/bar.css` | the dashboard bar ([bar-contract.md](bar-contract.md)) |
| `@nettsmed/chat-widget/graf`, `/graf/react`, `/graf.css` | a chart of numbers a tool returned ([graf.md](graf.md)): the tool in the core, the drawing a shared part |
| `@nettsmed/chat-widget/panel`, `/panel.css` | the guest panel for a public site ([panel.md](panel.md)) |
| `@nettsmed/chat-widget/lese`, `/lese.css` | the reading format for a document ([lese.md](lese.md)) |

`sendFraRute` is the whole connection to a route made with `createChatHandler`:

```ts
import { lagSamtaleLager, sendFraRute } from "@nettsmed/chat-widget/kjerne";

const send = sendFraRute({
  url: "/api/chat",
  oktId: () => sessionId,
  felter: () => ({ pageUrl: location.href, pageTitle: document.title }),
  tekster: {
    forMange: "Too many questions at once. Try again in a minute.",
    feil: "I cannot answer right now.",
    brutt: "The connection was lost before the answer was done.",
    avkortet: "The answer got too long and was cut here.",
  },
});
```

- An answer is whole only when the server says so. A lost connection, an error, the model's length limit, a filter and a
  model that still had tools to run all end in `feil` with the text so far kept. So does an answer without a word.
- Nothing the server writes about an error is shown: not on a failed request, not halfway, and not `errorMessage`, which
  the handler sends as an answer when a cap is spent. The texts are the format's, so they are in the right language. A
  tool's own name is never shown either: give `verktoyStatus` a text.
- The page's query is not sent as the referrer.
- A long conversation is trimmed to what the server takes (`STANDARD_GRENSER`: 30 messages, 4,000 characters each,
  16,000 in all).

## What is not shared yet

- The shared styles are still in `bar/bar.css`, which `panel.css` and `lese.css` import. The class names say `cw-bar-`.
- `src/ChatWidget.tsx` (the first widget) runs on `useChat` and stands outside the layers. Two of its files,
  `src/MessageText.tsx` and `src/scrollStickiness.ts`, are used by the shared parts. They stay in `src/` because apps scan
  that folder for class names.
- The bar has two engines: the store, and `useBarSamtale` for an app that keeps the thread itself. Both run an answer
  through the same `lesStrom`.
