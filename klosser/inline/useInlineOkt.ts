// The card's session: one marked text, one stream at a time, and what Godta and the extra actions do. The document is
// only ever changed by the app's own functions, and those run only from `godta` and `ekstra` here.
import { useCallback, useEffect, useRef, useState } from "react";
import { avgrensStrom } from "../../kjerne/strom";
import type { BarHendelse } from "../../kjerne/types";
import { erAbortError } from "../../kjerne/kjor";
import type { InlineTekster } from "./tekster";
import { FRI_HANDLING } from "./types";
import type {
  InlineBestilling, InlineEkstra, InlineForslag, InlineHandling, InlineMarkering, InlineNyRunde, InlineSend, InlineSlag,
  InlineStart, InlineUtfall,
} from "./types";
import type { Angrelinje } from "./useAngrelinje";

export type InlineOkt<M> = {
  nr: number;
  markering: InlineMarkering<M>;
  fase: "liste" | "skriver" | "ferdig" | "stoppet" | "feil";
  bestilling: InlineBestilling<M> | null;
  slag: InlineSlag;
  statuser: readonly string[];
  tekst: string;
  feil: string;
  kanProvesIgjen: boolean;
  /** The app's accept or extra action is running. */
  opptatt: boolean;
  /** Why the app's accept or extra action did not go through. The suggestion still stands. */
  brukFeil: string | null;
};

type Valg<M> = {
  handlinger: readonly InlineHandling[];
  send: InlineSend<M>;
  godta: (forslag: InlineForslag<M>) => InlineUtfall | Promise<InlineUtfall>;
  tekster: InlineTekster;
  linje: Angrelinje;
  friSlag?: InlineSlag | undefined;
  /** The session opened (or took a new marked text), or closed. */
  onEndret: (apen: boolean, markering: InlineMarkering<M>) => void;
};

const tomOkt = { bestilling: null, slag: "endring", statuser: [], tekst: "", feil: "", kanProvesIgjen: true,
  opptatt: false, brukFeil: null } as const;

/** One event folded into the session. An answer without text is an error the user can retry. */
function medHendelse<M>(o: InlineOkt<M>, h: BarHendelse, tomtSvar: string): InlineOkt<M> {
  switch (h.type) {
    case "status": return { ...o, statuser: [...o.statuser, h.tekst] };
    case "tekst": return { ...o, tekst: o.tekst + h.delta };
    case "erstatt": return { ...o, tekst: h.tekst };
    case "ferdig": return o.tekst.trim() ? { ...o, fase: "ferdig" } : { ...o, fase: "feil", feil: tomtSvar };
    case "feil": return { ...o, fase: "feil", feil: h.melding, kanProvesIgjen: h.kanProvesIgjen !== false };
    default: return o;
  }
}

/** Session state with a copy that code after an await can read. */
function useTilstand<M>() {
  const [okt, settOkt] = useState<InlineOkt<M> | null>(null);
  const naa = useRef<InlineOkt<M> | null>(null);
  const sett = useCallback((neste: InlineOkt<M> | null) => {
    naa.current = neste;
    settOkt(neste);
  }, []);
  const endre = useCallback((f: (o: InlineOkt<M>) => InlineOkt<M>) => {
    if (naa.current) sett(f(naa.current));
  }, [sett]);
  return { okt, naa, sett, endre };
}

export function useInlineOkt<M>(valg: Valg<M>) {
  const { okt, naa, sett, endre } = useTilstand<M>();
  const siste = useRef(valg);
  siste.current = valg;
  const strom = useRef<AbortController | null>(null);
  const teller = useRef(0);
  /** How many times the app has said that an undo no longer fits. */
  const fjernet = useRef(0);

  const avbryt = useCallback(() => {
    strom.current?.abort();
    strom.current = null;
  }, []);
  const borte = useRef(false);
  useEffect(() => {
    borte.current = false;
    return () => {
      borte.current = true;
      avbryt();
    };
  }, [avbryt]);

  const kjor = useCallback(async (bestilling: InlineBestilling<M>) => {
    avbryt();
    const { handlinger, send, tekster, friSlag } = siste.current;
    const ctrl = new AbortController();
    strom.current = ctrl;
    const slag = handlinger.find((h) => h.id === bestilling.handling)?.slag
      ?? (bestilling.handling === FRI_HANDLING ? friSlag : undefined) ?? "endring";
    endre((o) => ({ ...o, ...tomOkt, fase: "skriver", bestilling, slag }));
    const gjelder = () => strom.current === ctrl;
    /** Only a running answer: an error in the source's cleanup must not take a finished one away. */
    const avslutt = (hvordan: Partial<InlineOkt<M>>) =>
      endre((o) => (o.fase === "skriver" ? { ...o, ...hvordan } : o));
    try {
      for await (const h of avgrensStrom(send(bestilling, ctrl.signal))) {
        if (!gjelder()) return;
        endre((o) => medHendelse(o, h, tekster.tomtSvar));
      }
      if (gjelder()) avslutt({ fase: "feil", feil: tekster.feilUtenSlutt });
    } catch (e) {
      // The thrown message never reaches the user: it can carry provider or internal detail.
      if (gjelder()) avslutt(erAbortError(e) ? { fase: "stoppet" } : { fase: "feil", feil: tekster.feilUtenSlutt });
    } finally {
      if (gjelder()) strom.current = null;
    }
  }, [avbryt, endre]);

  const apne = useCallback((markering: InlineMarkering<M>) => {
    avbryt();
    siste.current.linje.fjern();
    sett({ ...tomOkt, nr: ++teller.current, markering, fase: "liste" });
    siste.current.onEndret(true, markering);
  }, [avbryt, sett]);

  const lukk = useCallback(() => {
    const o = naa.current;
    if (!o) return;
    avbryt();
    // Told before the card leaves the page, so the app's callback can still see where the focus was.
    naa.current = null;
    siste.current.onEndret(false, o.markering);
    if (naa.current === null) sett(null);
  }, [avbryt, naa, sett]);

  const start = useCallback((s: InlineStart) => {
    const o = naa.current;
    if (o) void kjor({ ...s, markering: o.markering });
  }, [kjor, naa]);

  const stopp = useCallback(() => {
    if (!strom.current) return;
    avbryt();
    endre((o) => ({ ...o, fase: "stoppet" }));
  }, [avbryt, endre]);

  const igjen = useCallback(() => {
    const o = naa.current;
    if (o?.bestilling && !o.opptatt && o.fase !== "skriver") void kjor(o.bestilling);
  }, [kjor, naa]);

  /**
   * Runs the app's own function once. The card may be closed or opened on another text meanwhile (the app closes it
   * when its document changes), so what comes back touches the card only if it is still the same session.
   */
  const bruk = useCallback(async (f: (forslag: InlineForslag<M>) => ReturnType<InlineEkstra<M>["kjor"]>) => {
    const o = naa.current;
    if (!o?.bestilling || o.fase !== "ferdig" || o.opptatt) return;
    const { linje, tekster } = siste.current;
    endre((x) => ({ ...x, opptatt: true, brukFeil: null }));
    let u: InlineUtfall | InlineNyRunde;
    let foreldet = () => false;
    try {
      const svar = f({ tekst: o.tekst, bestilling: o.bestilling, markering: o.markering });
      // In the call, and in the microtasks it queued (a MutationObserver), the document changes by the app's own
      // write. After that, while the promise is pending, it can be the user's typing.
      let etterKallet = fjernet.current;
      queueMicrotask(() => { etterKallet = fjernet.current; });
      foreldet = () => fjernet.current !== etterKallet;
      u = await svar;
    } catch {
      u = { ok: false, feil: tekster.brukFeilet };
    }
    const samme = naa.current?.nr === o.nr;
    if ("igjen" in u) {
      // Off the page there is nobody to read a new answer, and nothing left to abort it.
      if (samme && borte.current) lukk();
      else if (samme) void kjor({ ...u.igjen, forslag: o.tekst, markering: o.markering });
    } else if (!u.ok) {
      const { feil } = u;
      if (samme) endre((x) => ({ ...x, opptatt: false, brukFeil: feil }));
      else linje.vis({ melding: feil, feil: true });
    } else {
      if (samme) lukk();
      // An empty `melding`: nothing was written, and what happened shows elsewhere (the panel opened).
      if (u.melding !== "") linje.vis({ melding: u.melding ?? tekster.endret, angre: foreldet() ? undefined : u.angre });
    }
  }, [endre, kjor, lukk, naa]);

  /** Takes the undo line away, and the undo that a pending `godta` would have offered. */
  const fjernAngre = useCallback(() => {
    fjernet.current++;
    siste.current.linje.fjern();
  }, []);

  const godta = useCallback(() => {
    if (naa.current && kanGodtas(naa.current)) void bruk((f) => siste.current.godta(f));
  }, [bruk, naa]);
  const ekstra = useCallback((e: InlineEkstra<M>, tekst: string) => void bruk((f) => e.kjor(f, tekst)), [bruk]);

  return { okt, naa, apne, start, lukk, stopp, igjen, godta, ekstra, fjernAngre };
}

export type InlineStyring<M> = ReturnType<typeof useInlineOkt<M>>;

/** Whether the answer is a change that would do anything. */
export const kanGodtas = <M>(o: InlineOkt<M>) =>
  o.fase === "ferdig" && o.slag === "endring" && o.tekst.trim() !== o.markering.tekst.trim();
