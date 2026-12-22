// `@nettsmed/chat-widget/bar`: the bar contract (docs/bar-contract.md). Imports nothing from `ai`, `@ai-sdk/*`,
// `next/*` or `server/` (test/bar-framework-free.test.ts), so apps on `ai` 6 and 7 can both use it.
export type {
  BarHendelse,
  BarHendelseType,
  BarMelding,
  BarSlutt,
  BarUtsending,
  GrepUtfall,
  KontekstElement,
  Send,
  TolkKommando,
  Tolking,
} from "./types";
export { avgrensStrom, erBarHendelse, erSlutt } from "./strom";
export { fraNdjson, tilNdjson, type Kilde } from "./ndjson";
export { fraUiMeldingsDeler, type UiDelerValg } from "./ui-deler";
export { BAR_TOKENS, type BarToken } from "./tokens";

// The bar UI (docs/bar-contract.md § What the package owns): React, `react-markdown` and `remark-gfm` as peers.
export { AiBar, type AiBarHandle, type AiBarProps } from "./AiBar";
export type { Startforslag } from "./Ark";
export { useErMobil } from "./useErMobil";
export { KontekstTast, useKontekstTast } from "./KontekstBrikker";
export { erKontekstTast, erMac, useKontekstRad, type RadMerke } from "./kontekst";
export { STANDARD_TEKSTER, type BarTekster } from "./tekster";
export type { RenderData, RenderTekst } from "./TraadVisning";
export {
  medHendelse, ryddTraad, tilHistorikk, TOM_TRAAD,
  type BarDataDel, type BarTraad, type BarTur, type BarTurTilstand,
} from "./traad";

// The inline card for marked text in an editor (docs/bar-contract.md § The inline card).
export * from "./inline";

// Conversations that run in the background (docs/bar-contract.md § Background conversations).
export { avbruddArsak, type AvbruddArsak } from "./kjor";
export {
  jobbTilSamtale, lagSamtaleLager,
  type JobbStatus, type Samtale, type SamtaleInn, type SamtaleLager, type SamtaleOversikt, type SamtaleStatus,
  type SamtaleValg, type SamtaleVarsel, type Sporring,
} from "./samtaler";
export { SamtaleLeverandor, useSamtaleLager } from "./SamtaleLeverandor";
