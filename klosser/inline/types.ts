// The inline card's contract (docs/bar-contract.md § The inline card). Types only: no editor, no `ai`, no framework.
import type { BarHendelse } from "../../kjerne/types";

/** Where the marked text stands, in viewport coordinates. A `DOMRect` fits. */
export type InlineRekt = { left: number; top: number; bottom: number };

/**
 * The marked text. `data` is the app's own (a range, the text around it); the card hands it back and never reads it.
 * An empty `tekst` is a caret: no pill, and the whole answer shows as added text.
 */
export type InlineMarkering<M> = {
  tekst: string;
  /** Read again on scroll and resize. `null` (the text is gone for now) keeps the last place. */
  anker: () => InlineRekt | null;
  data: M;
};

/** `endring` proposes new text (`del`/`ins`, Godta). `forklaring` only explains: plain text and no Godta. */
export type InlineSlag = "endring" | "forklaring";

/** One action in the list. With `under`, pressing it shows a second level instead of starting. */
export type InlineHandling = {
  id: string;
  navn: string;
  /** Default `endring`. */
  slag?: InlineSlag;
  under?: readonly { id: string; navn: string }[];
};

/** `InlineBestilling.handling` when the user wrote an instruction in the field. */
export const FRI_HANDLING = "fri";

/** What the app is asked to run. */
export type InlineBestilling<M> = {
  /** The action's id, or `FRI_HANDLING`. */
  handling: string;
  /** The id chosen on the second level. */
  valg?: string;
  /** The user's own words. */
  instruks?: string;
  /** Set when an extra action asked for a new round: the suggestion to work on instead of the marked text. */
  forslag?: string;
  markering: InlineMarkering<M>;
};

/** Supplied by the app: the same stream as the bar's `send`. `data` events are ignored. Must pass `signal` on. */
export type InlineSend<M> = (bestilling: InlineBestilling<M>, signal: AbortSignal) => AsyncIterable<BarHendelse>;

/** A finished answer: `tekst` is the stream's text as it came, `bestilling` what was asked. */
export type InlineForslag<M> = { tekst: string; bestilling: InlineBestilling<M>; markering: InlineMarkering<M> };

/**
 * What the app's write to the document gave. With `angre`, the undo line offers it. `angre` must change nothing
 * when the document has changed since the write: it returns `{ ok: false, feil }`, and the user reads `feil`, or throws,
 * and the user reads a generic text. Nothing returned, or `{ ok: true }`, means undone.
 */
export type InlineUtfall =
  | { ok: true; melding?: string; angre?: () => InlineAngret | Promise<InlineAngret> }
  | InlineAvslag;
/** The app said no. The user reads `feil`; a blank one from `angre` gives the generic text. */
export type InlineAvslag = { ok: false; feil: string };
export type InlineAngret = void | { ok: true } | InlineAvslag;

/** An extra action may instead ask for a new round on the suggestion («Be om endring»). */
export type InlineNyRunde = { igjen: { handling: string; valg?: string; instruks?: string } };

/** The app's own button on a finished answer. */
export type InlineEkstra<M> = {
  id: string;
  navn: string;
  /** Asks for one line of text first and passes it to `kjor`. */
  felt?: { plassholder: string };
  /** The first and filled button of an explanation, before Lukk. */
  hoved?: boolean;
  /** Which answers get the button. Default `endring`. */
  gjelder?: InlineSlag | "alle";
  /** Runs only when the user presses the button (or Enter in its field). */
  kjor: (forslag: InlineForslag<M>, tekst: string) =>
    InlineUtfall | InlineNyRunde | Promise<InlineUtfall | InlineNyRunde>;
};

/** What `start` runs without the list. */
export type InlineStart = { handling: string; valg?: string; instruks?: string };

/** What the app can do to the card through `ref`. */
export type AiInlineHandle<M> = {
  /** Opens the list on `markering`, or on the prop's. False when there is neither. */
  apne(markering?: InlineMarkering<M>): boolean;
  /** Runs an action at once, without the list. False when there is no marked text. */
  start(valg: InlineStart, markering?: InlineMarkering<M>): boolean;
  /** Closes the card and aborts its stream. Leaves the undo line, so it is safe to call when the document changes. */
  lukk(): void;
  /**
   * Takes the undo line away, when `angre` would no longer undo the right thing. While a promise from `godta` is
   * pending, it cancels the undo that would have followed; the message still comes.
   */
  fjernAngre(): void;
};
