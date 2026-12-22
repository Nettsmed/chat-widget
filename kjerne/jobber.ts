// The answers the pill tells about while the sheet is hidden: running, or ended and not seen yet. Pure, no React.

export type BarJobb = {
  /** The conversation (`BarTraad.id`); undefined when the app gives none. */
  samtaleId: string | undefined;
  turId: string;
  sporsmal: string;
  /** When it was sent (epoch ms). */
  start: number;
  tilstand: "jobber" | "ferdig" | "feil";
};

/** The list with `jobb` as its conversation's only one, last. */
export const medJobb = (jobber: readonly BarJobb[], jobb: BarJobb): readonly BarJobb[] =>
  [...jobber.filter((j) => j.samtaleId !== jobb.samtaleId), jobb];

/** The list without the jobs `borte` picks; the same list when it picks none. */
export function uten(jobber: readonly BarJobb[], borte: (j: BarJobb) => boolean): readonly BarJobb[] {
  return jobber.some(borte) ? jobber.filter((j) => !borte(j)) : jobber;
}

/** What the capsule shows: the newest ended answer first, else the newest running one and how many run. */
export type KapselTilstand = { jobb: BarJobb; antall: number };

export function kapselFor(jobber: readonly BarJobb[]): KapselTilstand | null {
  const sist = (js: readonly BarJobb[]) => js[js.length - 1];
  const kjorer = jobber.filter((j) => j.tilstand === "jobber");
  const jobb = sist(jobber.filter((j) => j.tilstand !== "jobber")) ?? sist(kjorer);
  return jobb ? { jobb, antall: jobb.tilstand === "jobber" ? kjorer.length : 1 } : null;
}

const TITTEL_MAKS = 40;

/** The question on one line, cut at a word. */
export function kortTittel(sporsmal: string): string {
  const linje = sporsmal.replace(/\s+/g, " ").trim();
  if (linje.length <= TITTEL_MAKS) return linje;
  const kuttet = linje.slice(0, TITTEL_MAKS);
  const ord = kuttet.lastIndexOf(" ");
  return `${(ord > TITTEL_MAKS / 2 ? kuttet.slice(0, ord) : kuttet).trimEnd()} …`;
}

/** Elapsed time as m:ss. */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
