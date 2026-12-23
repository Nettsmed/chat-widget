// The reading format's texts. The same rule as the panel's: every one is given, none falls back to another language.
import type { InlineTekster } from "../bar/inline/tekster";
import { PANEL_NORSK, type PanelGrunntekster } from "../panel/tekster";

export type LeseTekster = PanelGrunntekster & {
  tittel: string;
  hilsen: string;
  plassholder: string;
  bunntekst: string;
  /** The card's button that takes the answer on to the panel. */
  sporVidere: string;
  /** Why it could not, while an answer runs there. */
  opptatt: string;
  kort: Partial<InlineTekster>;
};

const FORBEHOLD = "Svaret er laget av KI og kan være feil.";

export const LESE_NORSK: Omit<LeseTekster, "tittel" | "hilsen" | "plassholder"> = {
  ...PANEL_NORSK,
  bunntekst: "Svarene er laget av KI og kan være feil.",
  sporVidere: "Spør videre",
  opptatt: "Vent til svaret i panelet er ferdig.",
  kort: {
    pille: "Spør KI", kortTittel: "Spør KI om det du har markert", plassholder: "Spør om dette …", markert: "Markert",
    forslag: "Svar", forbehold: FORBEHOLD, feilUtenSlutt: "Svaret stoppet før det var ferdig.",
    tomtSvar: "Fikk ikke noe svar.",
  },
};
