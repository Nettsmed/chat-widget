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
