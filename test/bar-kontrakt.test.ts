// The stream rules of the bar contract and the test kit apps run (docs/bar-contract.md § The stream).
import { describe, expect, it } from "vitest";
import {
  avgrensStrom, fraNdjson, tilNdjson, type BarHendelse, type Send, type TolkKommando,
} from "../bar";
import { barKontrakt, barTokens } from "../bar/kontrakt-test";

async function samle<T>(strom: AsyncIterable<T>): Promise<T[]> {
  const ut: T[] = [];
  for await (const x of strom) ut.push(x);
  return ut;
}

const vent = () => new Promise((ok) => setTimeout(ok, 1));

// ---- an example app, the way Utsikt or intern would supply the two functions -------------------------------------

type Kontekst = { bruker: string };
let skrevet = 0;

const tolkKommando: TolkKommando<Kontekst> = (tekst) => {
  const t = tekst.trim();
  if (!t) return { slag: "tom" };
  const kommando = /^ferdig(?:\s+(\S+))?$/.exec(t);
  if (!kommando) return { slag: "ai", tekst: t, nestenKommando: /^ferdi?g?\b/.test(t) };
  const ref = kommando[1];
  if (!ref) return { slag: "feil", feil: "ferdig trenger en oppgave" };
  return { slag: "grep", beskrivelse: `Marker ${ref} ferdig`, kjor: async () => ((skrevet += 1), { ok: true }) };
};

const send: Send<Kontekst> = async function* (melding, _kontekst, signal) {
  yield { type: "status", tekst: "Leser …" };
  for (const ord of melding.tekst.split(" ")) {
    await vent();
    if (signal.aborted) return;
    yield { type: "tekst", delta: `${ord} ` };
  }
  yield { type: "ferdig", id: "m1" };
};

barKontrakt({
  tolkKommando,
  send,
  kontekst: () => ({ bruker: "test" }),
  bivirkninger: () => skrevet,
  eksempler: {
    tolk: [
      { tekst: "", slag: "tom" },
      { tekst: "ferdig TSK-1", slag: "grep" },
      { tekst: "ferdig", slag: "feil" },
      { tekst: "hva haster i dag?", slag: "ai" },
    ],
    send: [{ tekst: "hva haster i dag", historikk: [] }],
  },
});

barTokens(["test/fixtures/bar-tokens.css"]);

// ---- the stream rules -------------------------------------------------------------------------------------------

describe("bar stream rules", () => {
  it("one end event per stream: nothing passes the first ferdig or feil", async () => {
    const ut = await samle(avgrensStrom([
      { type: "tekst", delta: "a" }, { type: "ferdig" }, { type: "tekst", delta: "b" }, { type: "feil", melding: "x" },
    ]));
    expect(ut).toEqual([{ type: "tekst", delta: "a" }, { type: "ferdig" }]);
  });

  it("an unknown or malformed event is ignored", async () => {
    const ut = await samle(avgrensStrom([
      { type: "fremtidig", x: 1 }, { type: "tekst" }, { type: "tekst", delta: 3 }, "tekst", null,
      { type: "tekst", delta: "ok" }, { type: "feil", melding: "nede", kanProvesIgjen: true },
    ]));
    expect(ut).toEqual([{ type: "tekst", delta: "ok" }, { type: "feil", melding: "nede", kanProvesIgjen: true }]);
  });

  it("abort gives no feil: the app's stream returns quietly", async () => {
    const styring = new AbortController();
    const ut: BarHendelse[] = [];
    for await (const h of send({ tekst: "en to tre fire", historikk: [] }, { bruker: "t" }, styring.signal)) {
      ut.push(h);
      if (h.type === "tekst") styring.abort();
    }
    expect(ut.map((h) => h.type)).toEqual(["status", "tekst"]);
  });
});

describe("NDJSON", () => {
  const hendelser: BarHendelse[] = [
    { type: "status", tekst: "Leser oppgaven …" },
    { type: "tekst", delta: "Blåbær\nsyltetøy " },
    { type: "erstatt", tekst: "Ærlig talt" },
    { type: "data", navn: "kilde", verdi: { ref: "TSK-1", n: [1, 2] } },
    { type: "ferdig", id: "m1" },
  ];

  it("round trip: tilNdjson → fraNdjson gives the same events", async () => {
    expect(await samle(fraNdjson(tilNdjson(hendelser)))).toEqual(hendelser);
  });

  it("one JSON object per line", async () => {
    const tekst = await new Response(tilNdjson(hendelser)).text();
    expect(tekst.split("\n").filter(Boolean).map((l) => JSON.parse(l))).toEqual(hendelser);
    expect(tekst.endsWith("\n")).toBe(true);
  });

  it("reads bytes split anywhere, also inside a multi-byte character", async () => {
    const bytes = new Uint8Array(await new Response(tilNdjson(hendelser)).arrayBuffer());
    for (const kutt of [1, 2, 3, 7, 13]) {
      const biter: Uint8Array[] = [];
      for (let i = 0; i < bytes.length; i += kutt) biter.push(bytes.slice(i, i + kutt));
      expect(await samle(fraNdjson(biter)), `chunks of ${kutt}`).toEqual(hendelser);
    }
  });

  it("skips lines that are not JSON or not an event, and stops at the end event", async () => {
    const linjer = ['{"type":"tekst","delta":"a"}', "ikke json", '{"type":"ny"}', "", '{"type":"ferdig"}',
      '{"type":"tekst","delta":"etter"}'].join("\n");
    expect(await samle(fraNdjson([linjer]))).toEqual([{ type: "tekst", delta: "a" }, { type: "ferdig" }]);
  });

  it("tilNdjson writes nothing after the end event", async () => {
    const tekst = await new Response(tilNdjson([{ type: "feil", melding: "x" }, { type: "ferdig" }])).text();
    expect(tekst).toBe('{"type":"feil","melding":"x"}\n');
  });
});
