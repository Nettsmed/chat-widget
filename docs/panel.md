# The guest panel (`./panel`)

A button in the corner of a public site that opens a conversation: a panel on a computer, a sheet on a phone. For
visitors, not for users: it has no commands, no context chips, no shortcut and no background jobs. Those are the bar's
([bar-contract.md](bar-contract.md)). Try it: `npm run demo`, then `/panel.html`.

```tsx
"use client";
import { GjestePanel, PANEL_ENGELSK } from "@nettsmed/chat-widget/panel";
import "@nettsmed/chat-widget/panel.css";

const tekster = {
  ...PANEL_ENGELSK,
  knapp: "Ask us",
  tittel: "Ask Naustvika farm",
  hilsen: "Hi! I can answer questions about the houses, the sauna and how to get here.",
  plassholder: "Write a question",
  bunntekst: "The answers are made by AI and can be wrong. Please do not share personal details.",
};

export const Assistent = () => (
  <GjestePanel
    sprak="en"
    tekster={tekster}
    kobling={{ url: "/api/chat", verktoyStatus: (navn) => (navn === "free_nights" ? "Looking for free nights …" : undefined) }}
    startforslag={["Is a weekend in June free?", "How do we get there?"]}
    lagring="en"
  />
);
```

The route is `createChatHandler` ([README](../README.md)). A public route needs its caps: set `maxOutputTokens`,
`visitorCap` and `spendCap` (README § Caps on use and cost). A visitor who meets one sees the panel's own `feil`, in the
site's language: the handler's `errorMessage` is never shown here.

| Prop | What |
|---|---|
| `kobling` | The route: `{ url, verktoyStatus?, dataStatus?, headers?, felter?, grenser? }`, or a `send` of the site's own |
| `tekster` | Every text, all required. `PANEL_NORSK` and `PANEL_ENGELSK` hold the ones that are the same on every site; a new language writes them all, and TypeScript says what is missing |
| `sprak` | The language of the texts (BCP 47), set as `lang` so a screen reader says them right |
| `startforslag` | Questions to start with. A press asks at once |
| `lagring` | The key the conversation is kept under in this tab, one per language, and one per panel if a page has two. A new key is a new conversation. `false`: kept nowhere |
| `mobilBredde` | Below this width (px, 640) it opens as a sheet, and so it does on a phone on its side. What is open stays what it is when the window changes |
| `maksTegn` | The most characters in a question (2,000; never over `kobling.grenser`, or the server's 4,000) |
| `renderTekst`, `renderData` | Draw an answer or its `data` parts with the site's own components |
| `onHendelse` | `apnet`, `spurt` (also a question asked again), `svart`, `feilet`, for the site's statistics. Never what was written |

## Tokens

The same list as the bar's (bar-contract.md § The token list), and none has a default. Define them on `:root`, or on
`.cw-panel` alone when the site's own `--primary` or `--line` means something else. `--primary` with `--surface` on it is
the button: check that the pair has a contrast of at least 4.5.

## What it promises

- **What is kept, and where.** The 20 newest questions and their answers are in `sessionStorage`: they follow the visitor
  from page to page in the tab and go when it closes (a browser can bring them back with a tab it reopens or copies).
  A visitor who asks nothing leaves nothing.
- **What is sent.** The conversation, a random id for it, and the page's address and title. Never the address's query or
  hash, which can hold a booking code, not even as the referrer. What the server logs is the site's to tell its visitors.
- **Closing is not stopping.** An answer goes on when the panel closes, and the button says when it is ready. Only Stopp,
  «new conversation» and a new page end it. An answer the new page cut off keeps its text and can be asked again.
- **A cut answer never looks whole.** A lost connection, an error and the model's length limit each say so.
- **Focus.** On a computer the field takes it when the panel opens; on a phone the sheet does, so no keyboard covers the
  greeting. Esc and ✕ give it back to the button. On a computer the page beside the panel can still be used,
  and Esc in the site's own field or dialog is the site's.
- **Links.** To the site itself they stay in the tab; others open a new one. A phone number (`tel:`) and an e-mail address
  can be pressed. An image in an answer is shown as a link and never loads on its own.
