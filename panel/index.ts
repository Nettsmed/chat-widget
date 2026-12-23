// `@nettsmed/chat-widget/panel`: the guest panel for a public site. Styles: `@nettsmed/chat-widget/panel.css`.
export { GjestePanel, type GjestePanelProps, type PanelHendelse } from "./GjestePanel";
export type { Kobling } from "../klosser/gjest/useGjestesamtale";
export {
  PANEL_ENGELSK, PANEL_NORSK, type PanelEgne, type PanelGrunntekster, type PanelTekster,
} from "./tekster";
export type { Startforslag } from "../klosser/Ark";
export type { RenderData, RenderTekst } from "../klosser/TraadVisning";
