// Drag to hide the mobile sheet: the decisions, pure and without a DOM (bar/useSveip.ts feeds them touch positions).

/** Let go this far down (px) or further: the sheet hides. */
export const SKJUL_PX = 96;
/** Let go at this speed downwards (px/ms) or faster: the sheet hides however short the drag was. */
export const SKJUL_FART = 0.55;
/** An upward flick at this speed (px/ms) or faster keeps the sheet however far it was pulled. */
export const OPP_FART = 0.3;
/** How far the finger moves before the drag picks an axis. */
export const LAS_PX = 8;
/** Only the last stretch of a drag counts as its speed. */
const FART_VINDU_MS = 100;

/** Where a touch started: the grabber or head, the thread (or the empty space where it goes), or anywhere else. */
export type SveipSone = "handtak" | "traad" | "annet";

/** Whether a drag may move the sheet. A drag that starts in a thread scrolled down from its top scrolls it instead. */
export function kanDra(sone: SveipSone, scrollTop: number): boolean {
  return sone === "handtak" || (sone === "traad" && scrollTop <= 0);
}

/** What the first real movement is: `vent` until it is long enough, `dra` downwards, `slipp` for anything else. */
export function lasRetning(dx: number, dy: number): "vent" | "dra" | "slipp" {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < LAS_PX) return "vent";
  return dy > 0 && dy >= Math.abs(dx) ? "dra" : "slipp";
}

/** One finger position: `t` the event's time (ms), `y` how far down it has moved (px). */
export type Prove = { t: number; y: number };

/** The speed at release (px/ms, positive is down). A finger that rested before it lifted has none. */
export function fartVedSlipp(prover: readonly Prove[], slutt: number): number {
  const siste = prover[prover.length - 1];
  if (!siste || slutt - siste.t > FART_VINDU_MS) return 0;
  const fra = prover.find((p) => siste.t - p.t <= FART_VINDU_MS) ?? siste;
  const dt = siste.t - fra.t;
  return dt > 0 ? (siste.y - fra.y) / dt : 0;
}

/** Release: hide past the distance or the speed. An upward flick wins over the distance. */
export function skalSkjule(y: number, fart: number): boolean {
  if (fart <= -OPP_FART) return false;
  return y >= SKJUL_PX || fart >= SKJUL_FART;
}

/** How long (ms) the sheet takes to leave the screen with `rest` px to go: quicker after a flick, never abrupt. */
export function skjulVarighet(rest: number, fart: number): number {
  return Math.round(Math.min(260, Math.max(140, rest / Math.max(fart, 1.2))));
}
