# Charts in an answer (`./graf`)

One tool that draws the numbers another tool has already returned. It works in any chat that calls tools: the app adds no
chart code for a new kind of number. Try it: `npm run demo`, then `/?scenario=graf`.

The model chooses the tool, the columns, the title and the chart type. It never writes a number: `lagGrafKilder` reads them
from the tool's own answer, so a chart cannot show a value the app did not return.

| Import | For |
|---|---|
| `@nettsmed/chat-widget/graf` | the server and the types: `GRAF_VERKTOY`, `lagGrafKilder`, `erGrafData`, `GRAF_DEL`. No React |
| `@nettsmed/chat-widget/graf/react` | `Graf`, the component |
| `@nettsmed/chat-widget/graf.css` | its styles. Reads the bar's tokens and no others |

## On the server

Make one `lagGrafKilder()` per question, never one for the whole process: it holds what this user's tools returned. Give
`husk` what the model is given and nothing more, since every column it holds can be drawn.

With the AI SDK (6 and 7):

```ts
import { jsonSchema, tool } from "ai";
import { GRAF_VERKTOY, lagGrafKilder, type GrafData } from "@nettsmed/chat-widget/graf";

const kilder = lagGrafKilder();
const grafer: GrafData[] = [];

// Around every read tool: const svar = await les(input); kilder.husk("arr_serie", svar); return svar;

const vis = tool({
  description: GRAF_VERKTOY.beskrivelse,
  inputSchema: jsonSchema(GRAF_VERKTOY.skjema),
  execute: async (input) => {
    const u = kilder.lag(input);
    if (!u.ok) return { feil: u.feil }; // the model reads which columns exist, and calls again
    grafer.push(u.graf);
    return { vist: true };
  },
});
```

Register it as `GRAF_VERKTOY.navn` and send each chart as a part named `GRAF_DEL` (`data-tallgraf` in a UI message stream).
With Anthropic's own SDK, `GRAF_VERKTOY.skjema` is the tool's `input_schema`, and a route that writes `BarHendelse`
yields `{ type: "data", navn: GRAF_DEL, verdi: u.graf }`.

## In the bar

```tsx
import { erGrafData, GRAF_DEL } from "@nettsmed/chat-widget/graf";
import { Graf } from "@nettsmed/chat-widget/graf/react";
import "@nettsmed/chat-widget/graf.css";

const renderData: RenderData = (del) =>
  del.navn === GRAF_DEL && erGrafData(del.verdi) ? <Graf graf={del.verdi} sprak="nb-NO" tekster={GRAF_TEKSTER} /> : null;
```

`Graf` does not need the bar. A chat of the app's own can draw it, as long as the page defines the tokens.

## Rules

- **Unit.** A column named `…Ore`, `…Minutter` or `…Prosent` has that unit whatever the model says. Øre are shown as kroner
  and minutes as hours. Two units never share an axis: the call is refused, and the model makes two charts.
- **Gaps.** `null` is a gap: a break in the line, no bar, and the app's word for it in the table. Never 0.
- **Nothing is added up.** Two rows with the same date are refused, not summed. Totals are the app's to make.
- **Limits.** 3 series, 400 dates, 20 names. When some are left out, the chart says how many there were.
- **The axis.** Bars start at 0. A line does too, unless its lowest value is more than 80 % of its highest.
- **Without colour or a mouse.** Series differ in lightness and dash. The arrow keys, a finger and the pointer move the
  reading above the plot, and a table holds every number.
