// Every text the bar shows. All are props (`tekster`) with these Norwegian defaults.

export type BarTekster = {
  /** Placeholder and accessible name of the field. */
  plassholder: string;
  send: string;
  stopp: string;
  /** Shown under a turn the user stopped. */
  stoppet: string;
  provIgjen: string;
  /** Chip when new content sits below the fold. */
  nyttSvar: string;
  /** Shown before the first `status` or text. */
  tenker: string;
  /** The `feil` text when the stream ended or threw without one. Never the thrown error's own message. */
  feilUtenSlutt: string;
  /** Hint next to a command: ⌘⏎ sends it to the model instead. */
  sporAi: string;
  /** Hint when `nestenKommando` is set. */
  nestenKommando: string;
  /** Hint when Enter is pressed on a question while an answer is still coming. */
  venterPaSvar: string;
  angre: string;
  angret: string;
  /** Hint when a command ran and gave no message. */
  kjort: string;
  /** Hint when `kjor` threw. Never the thrown error's own message. */
  kommandoFeilet: string;
  /** Mobile: the pill that opens the sheet. */
  mobilPille: string;
  /** Mobile: a shorter pill text for a screen under 360px wide. The pill's accessible name stays `mobilPille`. */
  mobilPilleKort?: string;
  /** Mobile: the sheet's title and the thread's accessible name. */
  arkTittel: string;
  lukk: string;
  /** Mobile: the label over the start chips. */
  forslag: string;
  /** The status capsule: what a screen reader hears before the title. */
  kapselJobber: string;
  kapselFerdig: string;
  kapselFeil: string;
  /** The status capsule when several answers run: «2 jobber». */
  kapselFlere: string;
};

export const STANDARD_TEKSTER: BarTekster = {
  plassholder: "Kommando eller spørsmål",
  send: "Send",
  stopp: "Stopp",
  stoppet: "Stoppet",
  provIgjen: "Prøv igjen",
  nyttSvar: "Nytt svar",
  tenker: "Tenker …",
  feilUtenSlutt: "Svaret stoppet før det var ferdig.",
  sporAi: "spør AI",
  nestenKommando: "Ser ut som en kommando med skrivefeil. ⏎ lar AI tolke den.",
  venterPaSvar: "Svaret kommer. Stopp det før du spør igjen.",
  angre: "Angre",
  angret: "Angret",
  kjort: "Kjørt",
  kommandoFeilet: "Kommandoen feilet.",
  mobilPille: "Skriv eller spør",
  arkTittel: "Samtale",
  lukk: "Lukk",
  forslag: "Forslag",
  kapselJobber: "Jobber",
  kapselFerdig: "Ferdig",
  kapselFeil: "Feilet",
  kapselFlere: "jobber",
};
