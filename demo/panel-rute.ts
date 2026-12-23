// A pretend chat route: the same stream `createChatHandler` writes, with invented answers and no network. The panel on
// the demo page reads it through `sendFraRute`, as a site does.
type Del = Record<string, unknown>;
type Svar = { sok?: boolean; tekst: string };
export type Sprak = "nb" | "en";
export type Utfall = "svar" | "brutt" | "feil" | "mange" | "langt";

const SVAR: Record<Sprak, { hvis: RegExp; svar: Svar }[]> = {
  nb: [
    { hvis: /ledig|natt|helg/i, svar: { sok: true, tekst: "Ja, helgen 12.–14. juni er det ledig i to av husene:\n\n| Hus | Senger | Pris per natt |\n|---|---|---|\n| Loftet | 4 | 1 900 kr |\n| Naustet | 6 | 2 600 kr |\n\nDu bestiller på [siden for overnatting](/overnatting/). Skal jeg si noe om hva som er med i prisen?" } },
    { hvis: /badstu|sauna/i, svar: { tekst: "Badstua ligger ved vannet og varmes opp for deg.\n\n- **Varighet:** 90 minutter\n- **Plass:** opptil åtte personer\n- **Ta med:** håndkle og badetøy\n\nDere er alene i badstua når dere har bestilt en tid." } },
    { hvis: /kom|vei|buss|båt|parker/i, svar: { tekst: "Med bil kjører du fv. 12 til enden og følger skiltet ned til gården. Det er gratis parkering ved låven.\n\nMed buss går du av på holdeplassen «Naustvika». Derfra er det ti minutter å gå. Se [rutetidene](https://www.example.com/rutetider)." } },
  ],
  en: [
    { hvis: /free|night|weekend|available/i, svar: { sok: true, tekst: "Yes, two of the houses are free on 12–14 June:\n\n| House | Beds | Price per night |\n|---|---|---|\n| The Loft | 4 | NOK 1,900 |\n| The Boathouse | 6 | NOK 2,600 |\n\nYou can book on [the page for stays](/stay/). Would you like to know what the price includes?" } },
    { hvis: /sauna/i, svar: { tekst: "The sauna is by the water, and we heat it for you.\n\n- **Time:** 90 minutes\n- **Room for:** up to eight people\n- **Bring:** a towel and swimwear\n\nWhen you book a slot, you have the sauna to yourselves." } },
    { hvis: /get|road|bus|boat|park/i, svar: { tekst: "By car, take road 12 to the end and follow the sign down to the farm. Parking by the barn is free.\n\nBy bus, get off at the stop «Naustvika». It is a ten-minute walk from there. See [the timetable](https://www.example.com/timetable)." } },
  ],
};
const ANNET: Record<Sprak, string> = {
  nb: "Det vet jeg ikke sikkert. Dette er en demo med noen få ferdige svar. Prøv å spørre om ledige netter, badstua eller hvordan dere kommer dit.",
  en: "I am not sure about that. This is a demo with a few ready answers. Try asking about free nights, the sauna or how to get here.",
};

const vent = (ms: number, signal: AbortSignal) => new Promise<void>((ferdig, avbrutt) => {
  const t = setTimeout(ferdig, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); avbrutt(signal.reason as Error); }, { once: true });
});

/** The parts of one answer and the pause before each (ms). */
function* deler(svar: Svar, utfall: Utfall): Generator<[number, Del]> {
  yield [250, { type: "start" }];
  if (svar.sok) {
    yield [500, { type: "tool-input-start", toolCallId: "s1", toolName: "ledige_netter" }];
    yield [1100, { type: "tool-output-available", toolCallId: "s1", output: {} }];
  }
  yield [350, { type: "text-start", id: "t" }];
  const ord = svar.tekst.split(/(?<=\s)/);
  for (const [i, delta] of ord.entries()) {
    if (utfall === "brutt" && i === 8) return;
    yield [28, { type: "text-delta", id: "t", delta }];
  }
  yield [0, { type: "text-end", id: "t" }];
  yield [0, { type: "finish", finishReason: utfall === "langt" ? "length" : "stop" }];
}

/** What happened to each request, for the browser probe: a stopped answer must let go of its connection. */
export const logg: { sluttet: number; avbrutt: number } = { sluttet: 0, avbrutt: 0 };

export function lagDemoRute(sprak: Sprak, utfall: () => Utfall): typeof fetch {
  return async (_url, init) => {
    const signal = init?.signal ?? new AbortController().signal;
    const kropp = JSON.parse(String(init?.body)) as { messages: { parts: { text: string }[] }[] };
    const sporsmal = kropp.messages.at(-1)?.parts[0]?.text ?? "";
    const u = utfall();
    if (u === "feil" || u === "mange") {
      await vent(500, signal);
      return new Response("{}", { status: u === "mange" ? 429 : 500, headers: { "Content-Type": "application/json" } });
    }
    const svar = SVAR[sprak].find((s) => s.hvis.test(sporsmal))?.svar ?? { tekst: ANNET[sprak] };
    const strom = new ReadableStream<Uint8Array>({
      async start(c) {
        const skriv = (x: string) => c.enqueue(new TextEncoder().encode(`data: ${x}\n\n`));
        try {
          for (const [pause, del] of deler(svar, u)) { await vent(pause, signal); skriv(JSON.stringify(del)); }
          logg.sluttet += 1;
          c.close();
        } catch (e) {
          logg.avbrutt += 1;
          c.error(e);
        }
      },
    });
    return new Response(strom, { headers: { "Content-Type": "text/event-stream" } });
  };
}
