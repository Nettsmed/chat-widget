// The reading format's texts. Every one is required: a site in a new language gets a type error for what it has not
// translated, never a silent text in another language.
import type { InlineTekster } from "../klosser/inline/tekster";
import type { FeltTekster, TraadTekster } from "../klosser/tekster";
import type { RuteTekster } from "../kjerne/rute";

/** Texts that are the same on every site in a language. `LESE_NORSK` and `LESE_ENGELSK` hold them. */
export type LeseGrunntekster = Omit<TraadTekster, "arkTittel" | "skjulJobb" | "storre" | "mindre" | "egenSide">
  & Omit<FeltTekster, "plassholder"> & Required<RuteTekster> & {
    /** The label over the start suggestions. */
    forslag: string;
    /** The button that starts over. */
    nySamtale: string;
    /** What an image in an answer is called. It is shown as a link and never loads on its own. */
    bilde: string;
    /** One line under the panel's field: that the answers come from AI and can be wrong. */
    bunntekst: string;
    /** The card's button that takes the question and its answer on to the panel. */
    sporVidere: string;
    /** Why it could not: an answer runs in the panel. */
    opptatt: string;
    /** What the model reads for a question about marked text: `{sitat}` and `{sporsmal}`. */
    omSitat: string;
    /** The card at the marked text. */
    kort: Required<InlineTekster>;
  };

/** What this assistant says about itself. */
export type LeseEgne = {
  /** The panel's title, and what a screen reader calls the conversation. */
  tittel: string;
  /** The first message in the panel, before anything is asked. */
  hilsen: string;
  /** Placeholder and accessible name of the field at the foot and of the panel's. */
  plassholder: string;
};

export type LeseTekster = LeseGrunntekster & LeseEgne;

export const LESE_NORSK: LeseGrunntekster = {
  tenker: "Tenker …",
  stoppet: "Stoppet",
  provIgjen: "Prøv igjen",
  nyttSvar: "Nytt svar",
  lukk: "Lukk",
  send: "Send",
  stopp: "Stopp",
  forslag: "Forslag",
  nySamtale: "Ny samtale",
  bilde: "Bilde",
  forMange: "Det kom mange spørsmål på kort tid. Vent et minutt og prøv igjen.",
  feil: "Jeg får ikke svart akkurat nå.",
  brutt: "Svaret stoppet før det var ferdig.",
  avkortet: "Svaret ble for langt og er kuttet her. Spør gjerne om én del om gangen.",
  bunntekst: "Svarene er laget av KI og kan være feil.",
  sporVidere: "Spør videre",
  opptatt: "Vent til svaret i panelet er ferdig.",
  omSitat: "Spørsmålet gjelder denne teksten på siden:\n\n«{sitat}»\n\n{sporsmal}",
  kort: {
    pille: "Spør KI", kortTittel: "Spør KI om det du har markert", markert: "Markert", vedMarkoren: "Markert",
    plassholder: "Spør om dette …", send: "Send", lukk: "Lukk", tilbake: "Tilbake", tenker: "Tenker …", stopp: "Stopp",
    stoppet: "Stoppet", provIgjen: "Prøv igjen", forslag: "Svar", godta: "Godta", settInn: "Sett inn",
    forkast: "Lukk", ingenEndring: "", feilUtenSlutt: "Svaret stoppet før det var ferdig.",
    tomtSvar: "Fikk ikke noe svar.", brukFeilet: "Det gikk ikke. Prøv igjen.",
    forbehold: "Svaret er laget av KI og kan være feil.", endret: "", angre: "Angre", angret: "Angret",
    angreFeilet: "Kunne ikke angre.",
  },
};

export const LESE_ENGELSK: LeseGrunntekster = {
  tenker: "Thinking …",
  stoppet: "Stopped",
  provIgjen: "Try again",
  nyttSvar: "New answer",
  lukk: "Close",
  send: "Send",
  stopp: "Stop",
  forslag: "Suggestions",
  nySamtale: "New conversation",
  bilde: "Image",
  forMange: "That was a lot of questions in a short time. Wait a minute and try again.",
  feil: "I cannot answer right now.",
  brutt: "The answer stopped before it was done.",
  avkortet: "The answer got too long and was cut here. Try asking about one part at a time.",
  bunntekst: "The answers are made by AI and can be wrong.",
  sporVidere: "Ask more",
  opptatt: "Wait until the answer in the panel is done.",
  omSitat: "The question is about this text on the page:\n\n“{sitat}”\n\n{sporsmal}",
  kort: {
    pille: "Ask AI", kortTittel: "Ask AI about what you have marked", markert: "Marked", vedMarkoren: "Marked",
    plassholder: "Ask about this …", send: "Send", lukk: "Close", tilbake: "Back", tenker: "Thinking …", stopp: "Stop",
    stoppet: "Stopped", provIgjen: "Try again", forslag: "Answer", godta: "Accept", settInn: "Insert",
    forkast: "Close", ingenEndring: "", feilUtenSlutt: "The answer stopped before it was done.",
    tomtSvar: "There was no answer.", brukFeilet: "That did not work. Try again.",
    forbehold: "The answer is made by AI and can be wrong.", endret: "", angre: "Undo", angret: "Undone",
    angreFeilet: "Could not undo.",
  },
};
