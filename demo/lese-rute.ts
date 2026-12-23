// A stand-in for the site's chat route: finds a ready answer and gives it word by word, as a model would.
import type { BarHendelse, Send } from "../kjerne/types";
import type { Dok } from "./lese-innhold";

export type Utfall = "svar" | "brutt" | "feil";

const vent = (ms: number, signal: AbortSignal) => new Promise<void>((ferdig, avbrutt) => {
  const t = setTimeout(ferdig, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); avbrutt(signal.reason as Error); }, { once: true });
});

/** The paragraph a quote stands in, and what the press asked for. */
function omSitatet(dok: Dok, sted: string, sporsmal: string): string | null {
  const del = dok.deler.find((d) => d.id === sted || d.punkter.some((p) => p.id === sted));
  if (!del) return null;
  const handling = dok.handlinger.find((h) => h.sporsmal === sporsmal);
  if (!handling) return null;
  if (handling.id === "andre") return del.andre;
  return (del.punkter.find((p) => p.id === sted) ?? del.punkter[0]!).enkelt;
}

export function finnSvar(dok: Dok, sporsmal: string, sted?: string): string {
  const direkte = sted ? omSitatet(dok, sted, sporsmal) : null;
  return direkte ?? dok.fritt.find((f) => f.hvis.test(sporsmal))?.svar ?? dok.vetIkke;
}

export function lagSend(dok: Dok, utfall: () => Utfall): Send<null> {
  return async function* (m, _k, signal): AsyncGenerator<BarHendelse> {
    const u = utfall();
    yield { type: "status", tekst: m.kontekstListe?.length ? "Leser det du har markert …" : "Leser dokumentet …" };
    await vent(700, signal);
    if (u === "feil") {
      yield { type: "feil", melding: "Jeg får ikke svart akkurat nå.", kanProvesIgjen: true };
      return;
    }
    const ord = finnSvar(dok, m.tekst, m.kontekstListe?.[0]?.id).split(/(?<=\s)/);
    for (const [i, delta] of ord.entries()) {
      if (u === "brutt" && i === Math.min(7, ord.length - 1)) {
        yield { type: "feil", melding: "Svaret stoppet før det var ferdig.", kanProvesIgjen: true };
        return;
      }
      await vent(38, signal);
      yield { type: "tekst", delta };
    }
    yield { type: "ferdig" };
  };
}
