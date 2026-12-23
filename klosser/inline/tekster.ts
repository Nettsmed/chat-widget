// Every text the inline card shows. No defaults here: the format gives them (klosser/tekster.ts).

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
