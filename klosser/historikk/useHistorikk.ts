"use client";
// Earlier conversations: the list from the app, and what opening and deleting one does to it. The app stores them and
// says who may see them.
import { useCallback, useEffect, useRef, useState } from "react";
import type { HistorikkRad } from "./gruppering";

/** Where the app keeps its conversations. Every function runs as the user who is signed in. */
export type HistorikkKilde = {
  /** The user's own conversations, in any order. Rejects when they cannot be read. */
  hent: (signal: AbortSignal) => Promise<readonly HistorikkRad[]>;
  /** Shows that conversation: the app reads it and gives it as `traad`. Rejects when it cannot. */
  apne: (id: string) => void | Promise<void>;
  /** Shows an empty conversation. */
  ny: () => void;
  /** Deletes it for good. Without it nothing can be deleted. When it is the one shown, the app also shows another. */
  slett?: (id: string) => Promise<void>;
};

export type HistorikkFeil = "hent" | "apne" | "slett";

type Tilstand = {
  /** `null` before the first answer. While they are read again the ones from before still show. */
  rader: readonly HistorikkRad[] | null;
  feil: HistorikkFeil | null;
  /** The one being opened or deleted. */
  jobber: string | null;
};

/** Reads the list while `aktiv`, and again when `nokkel` changes (a new question, another conversation). */
export function useHistorikk(kilde: HistorikkKilde, aktiv: boolean, nokkel: string) {
  const [t, sett] = useState<Tilstand>({ rader: null, feil: null, jobber: null });
  const naa = useRef(kilde);
  naa.current = kilde;
  const [forsok, settForsok] = useState(0);
  useEffect(() => {
    if (!aktiv) return;
    const stopp = new AbortController();
    naa.current.hent(stopp.signal).then(
      (rader) => { if (!stopp.signal.aborted) sett((x) => ({ ...x, rader, feil: x.feil === "hent" ? null : x.feil })); },
      () => { if (!stopp.signal.aborted) sett((x) => ({ ...x, feil: "hent" })); },
    );
    return () => stopp.abort();
  }, [aktiv, nokkel, forsok]);

  // Only the last choice counts: a slow answer to an earlier one never moves the reader away from it.
  const runde = useRef(0);
  useEffect(() => { if (!aktiv) runde.current += 1; }, [aktiv]);
  const gjor = useCallback(async (id: string, feil: HistorikkFeil, jobb: () => unknown): Promise<boolean> => {
    const nr = ++runde.current;
    sett((x) => ({ ...x, jobber: id, feil: null }));
    let ok = true;
    try {
      await jobb();
    } catch {
      ok = false;
    }
    if (nr !== runde.current) return false;
    sett((x) => ({ ...x, jobber: null, feil: ok ? null : feil }));
    return ok;
  }, []);
  const apne = useCallback((id: string) => gjor(id, "apne", () => naa.current.apne(id)), [gjor]);
  const slett = useCallback(async (id: string) => {
    if (await gjor(id, "slett", () => naa.current.slett?.(id))) {
      sett((x) => ({ ...x, rader: x.rader?.filter((r) => r.id !== id) ?? null }));
    }
  }, [gjor]);
  const provIgjen = useCallback(() => { sett((x) => ({ ...x, feil: null })); settForsok((n) => n + 1); }, []);
  return { ...t, apne, slett, provIgjen };
}

export type HistorikkStyring = ReturnType<typeof useHistorikk>;
