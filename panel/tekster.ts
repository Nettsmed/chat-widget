// The panel's texts. Every one is required: a site in a new language gets a type error for what it has not translated,
// never a silent text in another language.
import type { FeltTekster, TraadTekster } from "../klosser/tekster";
import type { RuteTekster } from "../kjerne/rute";

/** Texts that are the same on every site in a language. `PANEL_NORSK` and `PANEL_ENGELSK` hold them. */
export type PanelGrunntekster = Omit<TraadTekster, "arkTittel" | "skjulJobb"> & Omit<FeltTekster, "plassholder">
  & Required<RuteTekster> & {
    /** The label over the start suggestions. */
    forslag: string;
    /** The button that starts over. */
    nySamtale: string;
    /** Read after the button's text when an answer came while the panel was closed. */
    svarKlart: string;
    /** The same when it broke off. */
    svarBrutt: string;
    /** What an image in an answer is called. It is shown as a link and never loads on its own. */
    bilde: string;
  };

/** What this assistant says about itself. */
export type PanelEgne = {
  /** The corner button. */
  knapp: string;
  /** The panel's title, and what a screen reader calls the conversation. */
  tittel: string;
  /** The first message, before anything is asked. */
  hilsen: string;
  /** Placeholder and accessible name of the field. */
  plassholder: string;
  /** One line under the field, e.g. that the answers come from AI and can be wrong. */
  bunntekst: string;
};

export type PanelTekster = PanelGrunntekster & PanelEgne;

export const PANEL_NORSK: PanelGrunntekster = {
  tenker: "Tenker …",
  stoppet: "Stoppet",
  provIgjen: "Prøv igjen",
  nyttSvar: "Nytt svar",
  lukk: "Lukk",
  send: "Send",
  stopp: "Stopp",
  forslag: "Forslag",
  nySamtale: "Ny samtale",
  svarKlart: "svaret er klart",
  svarBrutt: "svaret stoppet før det var ferdig",
  bilde: "Bilde",
  forMange: "Det kom mange spørsmål på kort tid. Vent et minutt og prøv igjen.",
  feil: "Jeg får ikke svart akkurat nå.",
  brutt: "Svaret stoppet før det var ferdig.",
  avkortet: "Svaret ble for langt og er kuttet her. Spør gjerne om én del om gangen.",
};

export const PANEL_ENGELSK: PanelGrunntekster = {
  tenker: "Thinking …",
  stoppet: "Stopped",
  provIgjen: "Try again",
  nyttSvar: "New answer",
  lukk: "Close",
  send: "Send",
  stopp: "Stop",
  forslag: "Suggestions",
  nySamtale: "New conversation",
  svarKlart: "the answer is ready",
  svarBrutt: "the answer stopped before it was done",
  bilde: "Image",
  forMange: "That was a lot of questions in a short time. Wait a minute and try again.",
  feil: "I cannot answer right now.",
  brutt: "The answer stopped before it was done.",
  avkortet: "The answer got too long and was cut here. Try asking about one part at a time.",
};
