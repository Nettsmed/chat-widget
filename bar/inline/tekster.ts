// Every text the inline card shows. All are props (`tekster`) with these Norwegian defaults.

export type InlineTekster = {
  /** The pill over marked text. */
  pille: string;
  /** The card's accessible name. */
  kortTittel: string;
  /** The chip in the instruction field: marked text, or a caret. */
  markert: string;
  vedMarkoren: string;
  /** Placeholder and accessible name of the instruction field. */
  plassholder: string;
  send: string;
  lukk: string;
  tilbake: string;
  /** Shown before the first `status` or text. */
  tenker: string;
  stopp: string;
  stoppet: string;
  provIgjen: string;
  /** Accessible name of the answer. */
  forslag: string;
  godta: string;
  /** Godta when nothing was marked. */
  settInn: string;
  forkast: string;
  /** Shown when the answer is the same as the marked text. There is no Godta then. */
  ingenEndring: string;
  /** The error when the stream ended or threw without a `feil`. Never the thrown error's own message. */
  feilUtenSlutt: string;
  /** The error when the stream finished without any text. */
  tomtSvar: string;
  /** The error when the app's `godta` or an extra action threw. Never the thrown error's own message. */
  brukFeilet: string;
  /** Under an explanation, e.g. that it is made by AI and can be wrong. None by default. */
  forbehold?: string;
  /** The undo line. */
  endret: string;
  angre: string;
  angret: string;
  angreFeilet: string;
};

export const STANDARD_INLINE_TEKSTER: InlineTekster = {
  pille: "Spør AI",
  kortTittel: "AI på teksten",
  markert: "Markert",
  vedMarkoren: "Ved markøren",
  plassholder: "Hva skal AI gjøre?",
  send: "Send",
  lukk: "Lukk",
  tilbake: "Tilbake",
  tenker: "Tenker …",
  stopp: "Stopp",
  stoppet: "Stoppet",
  provIgjen: "Prøv igjen",
  forslag: "Forslag",
  godta: "Godta",
  settInn: "Sett inn",
  forkast: "Forkast",
  ingenEndring: "Forslaget er likt teksten.",
  feilUtenSlutt: "Svaret stoppet før det var ferdig. Teksten er ikke endret.",
  tomtSvar: "Fikk ikke noe svar. Teksten er ikke endret.",
  brukFeilet: "Kunne ikke gjøre det i teksten.",
  endret: "Endret i teksten",
  angre: "Angre",
  angret: "Angret",
  angreFeilet: "Kunne ikke angre.",
};
