# The reading format (`./lese`)

For a document someone reads: an agreement, a help article. Three parts, one component:

- **A field at the foot** of the window, over the text. A question there opens the panel. It steps aside while the card or the panel is open.
- **A card at the marked text.** The reader marks a passage, asks, and gets the answer beside it. The document never changes.
- **A panel** to ask on in. «Spør videre» takes the marked text, the question and its answer there. On a computer it stands
  beside the text and moves the page aside; on a phone it is the bar's sheet.

Try it: `npm run demo`, then `/lese.html`.

```tsx
"use client";
import { useRef } from "react";
import { Lesehjelp, LESE_NORSK } from "@nettsmed/chat-widget/lese";
import "@nettsmed/chat-widget/lese.css";

const tekster = {
  ...LESE_NORSK,
  tittel: "Spør om avtalen",
  hilsen: "Hva lurer du på? Jeg svarer ut fra det som står i avtalen.",
  plassholder: "Spør om avtalen …",
};
const handlinger = [{ id: "forklar", navn: "Forklar enklere", sporsmal: "Forklar dette enklere" }];

export function Dokument() {
  const ark = useRef<HTMLElement>(null);
  return (
    <article ref={ark} style={{ position: "relative" }}>
      …
      <Lesehjelp dokument={ark} kobling={{ url: "/api/chat" }} tekster={tekster} sprak="nb" handlinger={handlinger}
        startforslag={["Hvordan sier vi opp?"]} lagring="avtale-42" viker="#signering" />
    </article>
  );
}
```

`Lesehjelp` must stand inside the document, and the document must be positioned (`position: relative`): the card is placed
by it and scrolls with it. An ancestor with a `transform` or `filter` takes the field and the panel with it; avoid one.

| Prop | What |
|---|---|
| `dokument` | A ref to the document: what can be marked, and what the field stands over |
| `kobling` | The route: `{ url, verktoyStatus?, dataStatus?, headers?, felter?, grenser? }`, or a `send` of the site's own |
| `tekster` | Every text, all required. `LESE_NORSK` and `LESE_ENGELSK` hold the ones that are the same on every site |
| `sprak` | The language of the texts (BCP 47), set as `lang` |
| `handlinger` | Buttons on the card, beside the free question: `{ id, navn, sporsmal }`. `sporsmal` is what is sent and what the panel shows |
| `startforslag` | Questions to start with in the panel. A press asks at once |
| `lagring` | The key the conversation is kept under in this tab, one per document. `false`: kept nowhere |
| `eier` | Who the conversation belongs to, for a page that learns it after it is shown (§ A reader who logs in) |
| `spalte` | A selector in the document: the text's own column, when the document is wider than it. The field stands over it |
| `viker` | A selector: while that element is in view, the field at the foot is gone. For the part that needs the foot to itself, such as the signing |
| `mobilBredde` | Below this width (px, 760) the panel is a sheet, and so it is on a phone on its side |
| `maksTegn` | The most characters in a question (1,500) |
| `snarveier` | `false`: no ⌘J |
| `renderTekst`, `renderData` | Draw an answer or its `data` parts with the site's own components |
| `onHendelse` | `apnet`, `spurt`, `spurt-markert`, for the site's statistics. Never what was written |
| `ref` | `apne()`, `lukk()`, `veksle()`, `sporr(tekst)`, for a menu or a command palette of the site's own, and `glem()` for its log out |

## A reader who logs in

A static page does not know who reads it until the browser has asked. Give `eier` when the answer comes: an opaque id from
the server, never a name or an address. The conversation is then kept under `cw-lese:<lagring>:<eier>`.

- **From no owner to one**, the panel and what is written in it stay, and the questions so far go on after what that login
  has asked before. An answer that runs is first ended and kept under the key it was asked with.
- **From one owner to another, or to none**, the panel is new and empty.
- **Send the id with the question** (`kobling.headers`) and let the server use what belongs to the login only when it
  matches. Then no such answer can be kept where someone else reads it.
- **On log out** call `glem()`. A site that finds the login gone on the next page removes every `cw-lese:<lagring>:` key.

## Tokens

The bar's list (bar-contract.md § The token list), and none has a default. Define them on `:root`, or on `.cw-lese-lag` alone
when the site's own `--line` or `--ink` means something else. Then also give the two rules that stand in the site's own text
their colour, outside `.cw-lese-lag`: `::highlight(cw-lese)` (the marked text) and `.cw-lese-maal` (the place a link went to).

Leave room under the document, so its last lines can be read over the field: about 90px.

## What it promises

- **What the model reads.** A marked passage goes into the words of the question (`tekster.omSitat`), also when an earlier
  question is sent along as history. The route needs nothing new. A mark under 3 or over 1,500 characters is not a quote.
- **The card never offers to change the document**, and says under every answer that it is made by AI.
- **Links in an answer.** `#id` goes to that place in the document, shows it and gives it the focus; on a phone the sheet
  closes first. Let the model write such links: they are how a reader checks the answer. A link to a place the page does
  not have is left to the browser.
- **What is kept.** As in the guest panel ([panel.md](panel.md)): the newest questions and answers in `sessionStorage`, with
  the marked text, for this tab only. A reader who asks nothing leaves nothing.
- **A cut answer never looks whole**, in the card and in the panel: the text so far stays, and it says that it stopped.
- **Focus.** On a computer the panel's field takes it; on a phone the sheet does, so no keyboard covers the answer. Esc and
  ✕ give it back to where the reader came from.
