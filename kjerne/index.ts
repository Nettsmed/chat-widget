// `@nettsmed/chat-widget/kjerne`: what every format runs on. The stream, the conversation (send, stop, retry, cut
// connections), the store that keeps it, and a ready `send` for the package's own server route. No React, no CSS, and
// nothing from `ai`, `next/*` or `server/`, so a route handler, a script and an app on `ai` 6 or 7 can all import it.
export type {
  BarHendelse, BarHendelseType, BarMelding, BarSlutt, BarUtsending, KontekstElement, Send,
} from "./types";
export { avgrensStrom, erBarHendelse, erSlutt, FEIL_UTEN_SLUTT } from "./strom";
export { fraNdjson, tilNdjson, type Kilde } from "./ndjson";
export { fraUiMeldingsDeler, type UiDelerValg } from "./ui-deler";
export { lesSse, sendFraRute, STANDARD_GRENSER, type RuteGrenser, type RuteTekster, type RuteValg } from "./rute";
export {
  erAktiv, medHendelse, nyTur, ryddTraad, tilHistorikk, TOM_TRAAD,
  type BarDataDel, type BarTraad, type BarTur, type BarTurTilstand,
} from "./traad";
export { avbruddArsak, type AvbruddArsak } from "./kjor";
export {
  jobbTilSamtale, lagSamtaleLager,
  type JobbStatus, type Samtale, type SamtaleInn, type SamtaleLager, type SamtaleOversikt, type SamtaleStatus,
  type SamtaleValg, type SamtaleVarsel, type Sporring,
} from "./samtaler";
