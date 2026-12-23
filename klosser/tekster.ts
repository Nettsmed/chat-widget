// The texts the shared parts show. No defaults here: a format gives every one, so a site in another language never
// meets a text it did not choose. `BarTekster` (bar/) and `PanelTekster` (panel/) hold these and their own.

export type TraadTekster = {
  /** Accessible name of the thread; on a phone also the sheet's title. */
  arkTittel: string;
  /** Shown before the first `status` or text. */
  tenker: string;
  /** Shown under a turn the user stopped. */
  stoppet: string;
  provIgjen: string;
  /** Chip when new content sits below the fold. */
  nyttSvar: string;
  lukk: string;
  /** Under a running answer that can be hidden and goes on. */
  skjulJobb?: string;
  /** Over a thread that takes part of a page: more of it, less of it, and the whole of it on a page of its own. */
  storre?: string;
  mindre?: string;
  egenSide?: string;
};

export type FeltTekster = {
  /** Placeholder and accessible name of the field. */
  plassholder: string;
  send: string;
  stopp: string;
};

export type ArkTekster = Pick<TraadTekster, "arkTittel" | "lukk">;

/** The list of earlier conversations. */
export type HistorikkTekster = Pick<TraadTekster, "provIgjen"> & {
  nySamtale: string;
  /** The button that shows the list, and the list's name. */
  historikk: string;
  historikkSok: string;
  historikkHenter: string;
  historikkTom: string;
  historikkIngenTreff: string;
  historikkFeil: string;
  historikkApneFeil: string;
  historikkSlettFeil: string;
  iDag: string;
  iGaar: string;
  sisteUke: string;
  eldre: string;
  slett: string;
  /** The button on a row, and the question before it goes: `{tittel}`. */
  slettRad: string;
  slettSporsmal: string;
  avbryt: string;
  /** The language of the list's times and dates (BCP 47). */
  datosprak: string;
};

export const fyllTekst = (mal: string, tittel: string) => mal.replaceAll("{tittel}", tittel);
