// The conversation as a format draws it, whichever engine is behind it (the store, or the bar's own state).
import type { BarJobb } from "../kjerne/jobber";
import type { Samtale } from "../kjerne/samtaler";
import type { BarTraad } from "../kjerne/traad";
import type { KontekstElement } from "../kjerne/types";

export type BarSamtale = {
  traad: BarTraad;
  /** True while a stream runs in the thread shown. */
  strommer: boolean;
  /** Answers running, and answers that ended and are not seen yet, newest last. */
  jobber: readonly BarJobb[];
  /** Forget the ended answer of one conversation: the user has it in front of them. */
  sett: (samtaleId: string | undefined) => void;
  /** `kontekst`: the chips the question goes out with. The turn keeps them, and a retry sends the same. */
  /** True when the question was taken; false while an answer runs (nothing is sent; the field keeps its text). */
  sporr: (tekst: string, nestenKommando?: boolean, kontekst?: readonly KontekstElement[]) => boolean;
  /** Stops the answer of `samtaleId`, or of the conversation shown. An ended one leaves the capsule. */
  stopp: (samtaleId?: string) => void;
  provIgjen: (turId: string) => void;
  /** With a conversation store: shows another conversation (the capsule of one that is not shown). */
  velg?: (samtaleId: string) => void;
  /** With a conversation store: every conversation, for the status pills. */
  samtaler?: readonly Samtale[];
};
