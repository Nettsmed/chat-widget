"use client";
// The bar's inline card (docs/bar-contract.md § The inline card): the shared card with Norwegian texts of its own.
import { Inline, type InlineProps } from "../klosser/inline/Inline";
import type { InlineTekster } from "../klosser/inline/tekster";

export const STANDARD_INLINE_TEKSTER: InlineTekster = {
  pille: "Spør AI",
  kortTittel: "AI på teksten",
  markert: "Markert",
  vedMarkoren: "Ved markøren",
  plassholder: "Hva skal AI gjøre?",
  send: "Send",
  lukk: "Lukk",
  tilbake: "Tilbake",
  tenker: "Tenker …",
  stopp: "Stopp",
  stoppet: "Stoppet",
  provIgjen: "Prøv igjen",
  forslag: "Forslag",
  godta: "Godta",
  settInn: "Sett inn",
  forkast: "Forkast",
  ingenEndring: "Forslaget er likt teksten.",
  feilUtenSlutt: "Svaret stoppet før det var ferdig. Teksten er ikke endret.",
  tomtSvar: "Fikk ikke noe svar. Teksten er ikke endret.",
  brukFeilet: "Kunne ikke gjøre det i teksten.",
  endret: "Endret i teksten",
  angre: "Angre",
  angret: "Angret",
  angreFeilet: "Kunne ikke angre.",
};

export type AiInlineProps<M> = Omit<InlineProps<M>, "tekster"> & {
  /** Texts; any left out keep their Norwegian default. */
  tekster?: Partial<InlineTekster>;
};

export const AiInline = <M,>(p: AiInlineProps<M>) => (
  <Inline {...p} tekster={{ ...STANDARD_INLINE_TEKSTER, ...p.tekster }} />
);
