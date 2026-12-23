# Reading format (prototype, TSK-22683, AR-1455)

Not for merge. The source of the demo https://claude.ai/artifact/CvARygKkDWNq2PLM85Dfa1. `npm run demo`, then
`/lese.html`; `node demo/lese-probe.mjs` drives it at 390 and 1280 px.

What it found that the real format needs:

- The inline card must move from `bar/` to `klosser/`: `lese/` imports it here, and a format may not import another.
- `AiInline` got `friSlag` (a free question is an explanation), `tegnForklaring` (markdown and links), `hoved` on an extra
  button, `forbehold`, and an empty `melding` that shows no line.
- A cut or stopped explanation keeps its text in the card. Before, the card showed only the error.
- The panel must be opened from outside, with a question or without, and take a finished turn from the card.
- Docked from 1000 px it moves the page aside. From 760 to 1000 px it lies over the text's edge.
