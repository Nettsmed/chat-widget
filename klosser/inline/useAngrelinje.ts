// The line after Godta: «Endret i teksten · Angre», for 8 seconds.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { InlineAngret } from "./types";

export const ANGRE_SEKUNDER = 8;
const KVITTERING_SEKUNDER = 2;

export type AngreInnhold = {
  melding: string;
  angre?: (() => InlineAngret | Promise<InlineAngret>) | undefined;
  feil?: boolean;
};
export type AngreTilstand = AngreInnhold & { igjen: number };

export type Angrelinje = {
  tilstand: AngreTilstand | null;
  vis: (innhold: AngreInnhold) => void;
  /** Does nothing while the app's undo runs: that undo changes the document too, and its receipt must stand. */
  fjern: () => void;
  /** Runs `angre` once and shows how it went. */
  angre: () => void;
};

export function useAngrelinje(tekster: { angret: string; angreFeilet: string }): Angrelinje {
  const [tilstand, sett] = useState<AngreTilstand | null>(null);
  const naa = useRef<AngreTilstand | null>(null);
  const ur = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  /** How many undos run: a late one must not unprotect the line of a newer change whose undo still runs. */
  const angrer = useRef(0);
  const teksterRef = useRef(tekster);
  teksterRef.current = tekster;

  const oppdater = useCallback((t: AngreTilstand | null) => {
    naa.current = t;
    sett(t);
  }, []);
  const fjern = useCallback(() => {
    if (angrer.current > 0) return;
    clearInterval(ur.current);
    if (naa.current) oppdater(null);
  }, [oppdater]);
  const visI = useCallback((innhold: AngreInnhold, sekunder: number) => {
    clearInterval(ur.current);
    oppdater({ ...innhold, igjen: sekunder });
    ur.current = setInterval(() => {
      const t = naa.current;
      if (!t || t.igjen <= 1) fjern();
      else oppdater({ ...t, igjen: t.igjen - 1 });
    }, 1000);
  }, [fjern, oppdater]);
  const vis = useCallback((innhold: AngreInnhold) => visI(innhold, ANGRE_SEKUNDER), [visI]);

  const angre = useCallback(async () => {
    const t = naa.current;
    if (!t?.angre) return;
    const venter = { ...t, angre: undefined };
    clearInterval(ur.current);
    oppdater(venter);
    angrer.current += 1;
    let neste: AngreInnhold = { melding: teksterRef.current.angret };
    try {
      const u = await t.angre();
      if (u?.ok === false) neste = { melding: u.feil.trim() || teksterRef.current.angreFeilet, feil: true };
    } catch { // its message can be technical, so it is not shown
      neste = { melding: teksterRef.current.angreFeilet, feil: true };
    } finally {
      angrer.current -= 1;
    }
    // A newer line (or none) may have taken its place while the app worked.
    if (naa.current === venter) visI(neste, neste.feil ? ANGRE_SEKUNDER : KVITTERING_SEKUNDER);
  }, [oppdater, visI]);

  useEffect(() => () => clearInterval(ur.current), []);
  return useMemo(() => ({ tilstand, vis, fjern, angre: () => void angre() }), [tilstand, vis, fjern, angre]);
}
