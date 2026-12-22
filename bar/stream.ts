// `@nettsmed/chat-widget/bar/stream`: the bar's stream helpers and types without the UI. For a route handler or a
// server action that writes or reads the stream (`tilNdjson`, `fraNdjson`, `fraUiMeldingsDeler`): importing `./bar`
// there pulls in React, `react-markdown` and the CSS. Everything here is the same code as in `./bar`, and nothing under
// this file's imports reaches React (test/bar-framework-free.test.ts).
export type { BarHendelse, BarHendelseType, BarMelding, BarSlutt, BarUtsending, KontekstElement, Send } from "../kjerne/types";
export type { GrepUtfall, TolkKommando, Tolking } from "./types";
export { avgrensStrom, erBarHendelse, erSlutt } from "../kjerne/strom";
export { fraNdjson, tilNdjson, type Kilde } from "../kjerne/ndjson";
export { fraUiMeldingsDeler, type UiDelerValg } from "../kjerne/ui-deler";
export { BAR_TOKENS, type BarToken } from "../klosser/tokens";
