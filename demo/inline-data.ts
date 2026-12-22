// The inline demo's fake model: fixes the demo text's own typos, with the bar demo's scenarios.
import { FRI_HANDLING, type BarHendelse, type InlineBestilling, type InlineSend } from "../bar";
import type { Scenario } from "./data";

const SKRIVEFEIL: [RegExp, string][] = [
  [/ogås/g, "også"], [/teskt/g, "tekst"], [/meartert/g, "markert"], [/etssted/g, "et sted"], [/ (jo|altså) /gi, " "],
  [/\bai\b/g, "AI"], [/\s+/g, " "],
];

function bedre(tekst: string): string {
  const t = SKRIVEFEIL.reduce((s, [fra, til]) => s.replace(fra, til), tekst).trim();
  return t.replace(/(^|\. )(\p{Ll})/gu, (_m, foran: string, bokstav: string) => foran + bokstav.toUpperCase());
}

function svarFor(b: InlineBestilling<unknown>, sc: Scenario): string {
  if (b.handling === "forklar") {
    return "Avsnittet sier at du vil bruke AI der du skriver: markere tekst, be om en endring og se den før den settes "
      + "inn, uten å bytte til et eget panel.";
  }
  const t = bedre(b.forslag ?? b.markering.tekst);
  if (sc === "lang") return Array.from({ length: 12 }, (_, i) => `${i + 1}. ${t}`).join("\n\n");
  if (b.handling === "kortere" || b.handling === FRI_HANDLING) return `${t.split(/[.,]/)[0] ?? t}.`;
  return t;
}

/** Waits `ms`, or rejects with an `AbortError` when the signal aborts (like `fetch`). */
const vent = (ms: number, signal: AbortSignal) => new Promise<void>((ok, nei) => {
  const t = setTimeout(ok, ms);
  signal.addEventListener("abort", () => {
    clearTimeout(t);
    nei(Object.assign(new Error("Aborted"), { name: "AbortError" }));
  }, { once: true });
});

/** The first run plays the scenario; `feil` and `brudd` go through on the next. */
export function lagInlineSend(scenario: () => Scenario): InlineSend<unknown> {
  let forsok = 0;
  return async function* (b, signal): AsyncGenerator<BarHendelse> {
    const sc = forsok++ > 0 && scenario() !== "lang" ? "normal" : scenario();
    await vent(400, signal);
    yield { type: "status", tekst: "Leste markert tekst" };
    await vent(200, signal);
    yield { type: "status", tekst: b.handling === "forklar" ? "Svarer" : "Skriver om" };
    await vent(sc === "treg" ? 4000 : 500, signal);
    if (sc === "feil") {
      yield { type: "feil", melding: "Fikk ikke svar fra modellen. Teksten din er urørt." };
      return;
    }
    const biter = svarFor(b, sc).split(/(\s+)/);
    for (const bit of biter.slice(0, sc === "brudd" ? 9 : undefined)) {
      yield { type: "tekst", delta: bit };
      await vent(sc === "lang" ? 5 : 40, signal);
    }
    yield sc === "brudd" ? { type: "feil", melding: "Forbindelsen brøt. Ingenting er endret i teksten." }
      : { type: "ferdig" };
  };
}
