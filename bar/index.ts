// `@nettsmed/chat-widget/bar`: the bar contract (docs/bar-contract.md). Imports nothing from `ai`, `@ai-sdk/*`,
// `next/*` or `server/` (test/bar-framework-free.test.ts), so apps on `ai` 6 and 7 can both use it.
export type { BarHendelse, BarHendelseType, BarMelding, BarSlutt, BarUtsending, KontekstElement, Send } from "../kjerne/types";
export type { GrepUtfall, TolkKommando, Tolking } from "./types";
export { avgrensStrom, erBarHendelse, erSlutt } from "../kjerne/strom";
export { fraNdjson, tilNdjson, type Kilde } from "../kjerne/ndjson";
export { fraUiMeldingsDeler, type UiDelerValg } from "../kjerne/ui-deler";
export { BAR_TOKENS, type BarToken } from "../klosser/tokens";

// The bar UI (docs/bar-contract.md § What the package owns): React, `react-markdown` and `remark-gfm` as peers.
export type { TraadKort } from "./Flyt";
export { AiBar, type AiBarHandle, type AiBarProps } from "./AiBar";
export type { BarOpptak } from "./Komponist";
export type { Startforslag } from "../klosser/Ark";
export { useErMobil } from "../klosser/useErMobil";
export { KontekstTast, useKontekstTast } from "./KontekstBrikker";
export { erKontekstTast, erMac, useKontekstRad, type RadMerke } from "./kontekst";
export { STANDARD_TEKSTER, type BarTekster } from "./tekster";
// Earlier conversations (docs/bar-contract.md § Earlier conversations).
export type { HistorikkRad } from "../klosser/historikk/gruppering";
export type { HistorikkKilde } from "../klosser/historikk/useHistorikk";
export type { RenderData, RenderTekst } from "../klosser/TraadVisning";
export {
  medHendelse, ryddTraad, tilHistorikk, TOM_TRAAD,
  type BarDataDel, type BarTraad, type BarTur, type BarTurTilstand,
} from "../kjerne/traad";

// The inline card for marked text in an editor (docs/bar-contract.md § The inline card).
export { AiInline, STANDARD_INLINE_TEKSTER, type AiInlineProps } from "./AiInline";
export * from "../klosser/inline";

// Conversations that run in the background (docs/bar-contract.md § Background conversations).
export { avbruddArsak, type AvbruddArsak } from "../kjerne/kjor";
export {
  jobbTilSamtale, lagSamtaleLager,
  type JobbStatus, type Samtale, type SamtaleInn, type SamtaleLager, type SamtaleOversikt, type SamtaleStatus,
  type SamtaleValg, type SamtaleVarsel, type Sporring,
} from "../kjerne/samtaler";
export { SamtaleLeverandor, useSamtaleLager } from "./SamtaleLeverandor";
