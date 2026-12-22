// The thread as data: one turn per question, folded from `BarHendelse`. Pure, no React, so the app can store it.
import type { BarHendelse, BarMelding, KontekstElement } from "./types";

/** Where a turn stands. `venter` until the first event, `strommer` until the end event. */
export type BarTurTilstand = "venter" | "strommer" | "ferdig" | "stoppet" | "feil";

/** An app-defined part from a `data` event, drawn by the app's `renderData`. */
export type BarDataDel = { navn: string; verdi: unknown };

/** One question and its answer. Plain data: the app may store it as JSON. */
export type BarTur = {
  id: string;
  /** What the user asked, as sent to `send`. */
  sporsmal: string;
  /** `status` lines in order; the last one is the current step while nothing else has come. */
  statuser: readonly string[];
  /** The answer so far (markdown). */
  tekst: string;
  data: readonly BarDataDel[];
  tilstand: BarTurTilstand;
  /** The `feil` event's text, or the bar's generic text. Never a thrown error's own message. */
  feil?: string;
  kanProvesIgjen?: boolean;
  /** `nestenKommando` from the reading that sent this turn: the app's `renderData` should hold any action. */
  nestenKommando?: boolean;
  /** The `id` of the `ferdig` event, passed back in `historikk`. */
  svarId?: string;
  /** The chips the question was sent with (absent without chips). The thread shows them above the question. */
  kontekst?: readonly KontekstElement[];
  /**
   * The turn ended (`ferdig` or `feil`) while its conversation was not on screen. Plain data: it survives a remount and
   * storage, and is never cleared, so an app can hold a suggestion card until the user presses it.
   */
  ferdigUtenSyn?: true;
  /** Epoch ms of the question. A hand-in is merged into the thread in this order. */
  start?: number;
  /** The job this turn runs as on the server (the one `send` was given, or the one the app handed in). */
  jobbId?: string;
};

export type BarTraad = {
  turer: readonly BarTur[];
  /**
   * Which conversation this is, chosen by the app. With it the app can show another conversation while an answer runs:
   * the answer goes on, and `onTraadEndret` reports it with its own `id`.
   */
  id?: string;
};

export const TOM_TRAAD: BarTraad = { turer: [] };

/** A turn that runs until the stream says otherwise. */
export function nyTur(
  id: string, sporsmal: string, nestenKommando = false, kontekst: readonly KontekstElement[] = [],
): BarTur {
  const tur: BarTur = { id, sporsmal, statuser: [], tekst: "", data: [], tilstand: "venter" };
  return {
    ...tur, ...(nestenKommando ? { nestenKommando } : {}), ...(kontekst.length > 0 ? { kontekst } : {}),
  };
}

export const erAktiv = (t: BarTur) => t.tilstand === "venter" || t.tilstand === "strommer";

/** One event applied to a turn. A turn that has ended takes no more events. */
export function medHendelse(tur: BarTur, h: BarHendelse): BarTur {
  if (!erAktiv(tur)) return tur;
  switch (h.type) {
    case "status":
      return { ...tur, tilstand: "strommer", statuser: [...tur.statuser, h.tekst] };
    case "tekst":
      return { ...tur, tilstand: "strommer", tekst: tur.tekst + h.delta };
    case "erstatt":
      return { ...tur, tilstand: "strommer", tekst: h.tekst };
    case "data":
      return { ...tur, tilstand: "strommer", data: [...tur.data, { navn: h.navn, verdi: h.verdi }] };
    case "ferdig":
      return h.id === undefined ? { ...tur, tilstand: "ferdig" } : { ...tur, tilstand: "ferdig", svarId: h.id };
    case "feil":
      return { ...tur, tilstand: "feil", feil: h.melding, kanProvesIgjen: h.kanProvesIgjen ?? true };
  }
}

/** The turn stopped by the user. */
export const stoppet = (tur: BarTur): BarTur => (erAktiv(tur) ? { ...tur, tilstand: "stoppet" } : tur);

/**
 * A stored thread can hold turns left in `venter` or `strommer` with no stream behind them (the page was reloaded).
 * Those become `stoppet`; the turn that streams now (`aktivId`) is left alone. The bar does this for the thread it
 * shows; use it on the others when they are read from storage.
 */
export function ryddTraad(traad: BarTraad, aktivId?: string): BarTraad {
  const staende = traad.turer.some((t) => erAktiv(t) && t.id !== aktivId);
  return staende ? { ...traad, turer: traad.turer.map((t) => (t.id === aktivId ? t : stoppet(t))) } : traad;
}

/** The turn failed without a `feil` event (the stream ended early or threw). */
export const feilet = (tur: BarTur, melding: string): BarTur =>
  erAktiv(tur) ? { ...tur, tilstand: "feil", feil: melding, kanProvesIgjen: true } : tur;

/** The thread with one turn changed by id. */
export function medTur(traad: BarTraad, id: string, endre: (t: BarTur) => BarTur): BarTraad {
  return { ...traad, turer: traad.turer.map((t) => (t.id === id ? endre(t) : t)) };
}

/**
 * What `send` gets as `historikk`: the finished turns before `forId` (all when `forId` is absent). Stopped and
 * failed turns are left out, since their answer is not one the model gave in full.
 */
export function tilHistorikk(traad: BarTraad, forId?: string): BarMelding[] {
  const slutt = forId === undefined ? traad.turer.length : traad.turer.findIndex((t) => t.id === forId);
  return traad.turer.slice(0, slutt < 0 ? traad.turer.length : slutt).flatMap((t): BarMelding[] => {
    if (t.tilstand !== "ferdig") return [];
    const svar: BarMelding = t.svarId === undefined
      ? { rolle: "assistent", tekst: t.tekst }
      : { rolle: "assistent", tekst: t.tekst, id: t.svarId };
    return [{ rolle: "bruker", tekst: t.sporsmal }, svar];
  });
}
