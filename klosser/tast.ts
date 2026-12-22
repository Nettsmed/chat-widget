import type { KeyboardEvent } from "react";

/** A key held down repeats Enter (and Space on some browsers): the first press acts, the repeats do not. */
export const ikkeGjenta = (e: KeyboardEvent) => {
  if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
};
