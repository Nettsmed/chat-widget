// Every text the bar shows. All are props (`tekster`) with these Norwegian defaults.
import { FEIL_UTEN_SLUTT } from "../kjerne/strom";
import type { HistorikkTekster } from "../klosser/tekster";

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
  /** Desktop: more of the conversation, less of it, and the whole of it on a page of its own (`onEgenSide`). */
  storre: string;
  mindre: string;
  egenSide: string;
  /** A conversation store: the thread's button that hides the sheet or thread and leaves the answer running. */
  skjulJobb: string;
  /** The toast when an answer ended off screen; `{tittel}` is the conversation's title. */
  varselFerdig: string;
  varselFeil: string;
  varselApne: string;
  /** The status pills over the bar: the group's name, and the accessible names (`{tittel}`, `{n}` the rest). */
  pillerTittel: string;
  pillJobber: string;
  pillFerdig: string;
  pillFeil: string;
  pillerFlere: string;
  pillerFaerre: string;
  /** Context chips: the list's accessible name, and the label of the thread's list of what a question had. */
  kontekstTittel: string;
  /** The ✕ of a chip. `{label}` is the chip's text. */
  kontekstFjern: string;
  /** The «+N» button: `{n}` chips are folded; and the same button when they are all shown. */
  kontekstFlere: string;
  /** The arrow that closes the opened list; `{n}` is the number of chips. */
  kontekstFaerre: string;
  /** Said to a screen reader when the list changes by one chip (`{label}`) or by several (`{n}`). */
  kontekstLagtTil: string;
  kontekstFjernet: string;
  kontekstFlereLagtTil: string;
  kontekstFlereFjernet: string;
  /** The row hint of a chosen row: «⌘E fjern». */
  kontekstTastFjern: string;
} & Omit<HistorikkTekster, "provIgjen">;

export const STANDARD_TEKSTER: BarTekster = {
  plassholder: "Kommando eller spørsmål",
  send: "Send",
  stopp: "Stopp",
  stoppet: "Stoppet",
  provIgjen: "Prøv igjen",
  nyttSvar: "Nytt svar",
  tenker: "Tenker …",
  feilUtenSlutt: FEIL_UTEN_SLUTT,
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
  storre: "Større",
  mindre: "Mindre",
  egenSide: "Åpne på egen side",
  skjulJobb: "Skjul, la den jobbe",
  varselFerdig: "Ferdig: {tittel}",
  varselFeil: "Feilet: {tittel}",
  varselApne: "Åpne",
  pillerTittel: "Samtaler som jobber",
  pillJobber: "Jobber: {tittel}",
  pillFerdig: "Ferdig: {tittel}",
  pillFeil: "Feilet: {tittel}",
  pillerFlere: "+{n}, vis {n} til",
  pillerFaerre: "+{n}, vis færre",
  kontekstTittel: "Kontekst",
  kontekstFjern: "Fjern {label}",
  kontekstFlere: "+{n}, vis {n} til",
  kontekstFaerre: "Vis færre, {n} totalt",
  kontekstLagtTil: "Lagt til {label}",
  kontekstFjernet: "Fjernet {label}",
  kontekstFlereLagtTil: "{n} lagt til",
  kontekstFlereFjernet: "{n} fjernet",
  kontekstTastFjern: "fjern",
  nySamtale: "Ny samtale",
  historikk: "Tidligere samtaler",
  historikkSok: "Søk i det du har spurt om",
  historikkHenter: "Henter samtalene …",
  historikkTom: "Ingen tidligere samtaler ennå.",
  historikkIngenTreff: "Ingen treff.",
  historikkFeil: "Fikk ikke hentet samtalene.",
  historikkApneFeil: "Fikk ikke åpnet samtalen. Prøv igjen.",
  historikkSlettFeil: "Fikk ikke slettet samtalen. Prøv igjen.",
  iDag: "I dag",
  iGaar: "I går",
  sisteUke: "Siste uke",
  eldre: "Eldre",
  slett: "Slett",
  slettRad: "Slett «{tittel}»",
  slettSporsmal: "Slette «{tittel}»?",
  avbryt: "Avbryt",
  datosprak: "nb-NO",
};
