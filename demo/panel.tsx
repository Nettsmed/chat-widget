// Demo page for the guest panel: an invented farm by a fjord, in two looks and two languages, with a pretend route.
// `?tema=rund|skarp`, `?sprak=nb|en`, `?utfall=svar|brutt|feil|mange|langt`.
import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { sendFraRute } from "../kjerne";
import { GjestePanel, PANEL_ENGELSK, PANEL_NORSK, type PanelHendelse, type PanelTekster } from "../panel";
import "../panel/panel.css";
import "./panel.css";
import { lagDemoRute, logg, type Sprak, type Utfall } from "./panel-rute";

type Tema = "rund" | "skarp";

const TEKSTER: Record<Sprak, PanelTekster> = {
  nb: {
    ...PANEL_NORSK,
    knapp: "Spør oss",
    tittel: "Spør Naustvika gård",
    hilsen: "Hei! Jeg svarer på spørsmål om husene, badstua og hvordan dere kommer hit.",
    plassholder: "Skriv et spørsmål",
    bunntekst: "Svarene lages av KI og kan være feil. Ikke skriv personopplysninger her.",
  },
  en: {
    ...PANEL_ENGELSK,
    knapp: "Ask us",
    tittel: "Ask Naustvika farm",
    hilsen: "Hi! I can answer questions about the houses, the sauna and how to get here.",
    plassholder: "Write a question",
    bunntekst: "The answers are made by AI and can be wrong. Please do not share personal details.",
  },
};
const FORSLAG: Record<Sprak, string[]> = {
  nb: ["Er det ledig en helg i juni?", "Hvordan fungerer badstua?", "Hvordan kommer vi dit?"],
  en: ["Is a weekend in June free?", "How does the sauna work?", "How do we get there?"],
};
const SOK: Record<Sprak, string> = { nb: "Ser etter ledige netter …", en: "Looking for free nights …" };
const SIDE: Record<Sprak, { tittel: string; ingress: string; deler: [string, string][] }> = {
  nb: {
    tittel: "Sov ved fjorden på Naustvika gård",
    ingress: "Fire hus, en badstue ved vannet og en gård i drift. Dette stedet er oppdiktet: siden viser bare gjestepanelet nede i hjørnet.",
    deler: [
      ["Husene", "Loftet har plass til fire, Naustet til seks. Alle husene har kjøkken, bad og vedovn, og ligger en kort gåtur fra vannet."],
      ["Badstua", "Badstua har vindu mot fjorden og plass til åtte. Dere bestiller en tid og har den for dere selv i halvannen time."],
      ["Gården", "Sauene går ute fra mai til oktober. Går dere turen opp til stølen, går dere gjennom beitet deres. Lukk grinda etter dere."],
      ["Veien hit", "Fylkesveien slutter ved gården. Det går buss fra byen fire ganger om dagen, og om sommeren legger rutebåten til ved kaia."],
    ],
  },
  en: {
    tittel: "Sleep by the fjord at Naustvika farm",
    ingress: "Four houses, a sauna by the water and a working farm. This place is invented: the page only shows the guest panel in the corner.",
    deler: [
      ["The houses", "The Loft sleeps four, the Boathouse six. Every house has a kitchen, a bathroom and a wood stove, a short walk from the water."],
      ["The sauna", "The sauna looks out on the fjord and has room for eight. You book a slot and have it to yourselves for an hour and a half."],
      ["The farm", "The sheep are out from May to October. The path to the summer farm goes through their pasture. Please close the gate behind you."],
      ["Getting here", "The road ends at the farm. A bus from town runs four times a day, and in summer the ferry stops at the quay."],
    ],
  },
};

const param = new URLSearchParams(location.search);
const fra = <T extends string>(navn: string, lov: readonly T[]): T => lov.find((x) => x === param.get(navn)) ?? lov[0]!;
const hendelser: PanelHendelse[] = [];
Object.assign(window, { demoLogg: logg, demoHendelser: hendelser });

function Demo() {
  const [tema, settTema] = useState<Tema>(() => fra("tema", ["rund", "skarp"]));
  const [sprak, settSprak] = useState<Sprak>(() => fra("sprak", ["nb", "en"]));
  const [utfall, settUtfall] = useState<Utfall>(() => fra("utfall", ["svar", "brutt", "langt", "feil", "mange"]));
  const send = useMemo(() => sendFraRute<null>({
    url: "/api/chat", tekster: TEKSTER[sprak], fetch: lagDemoRute(sprak, () => utfall), verktoyStatus: () => SOK[sprak],
  }), [sprak, utfall]);
  const s = SIDE[sprak];
  return (
    <div data-tema={tema}>
      <div className="side" lang={sprak}>
        <div className="side-smal">
          <fieldset className="velgere" lang="nb">
            <label>Utseende
              <select value={tema} onChange={(e) => settTema(e.target.value as Tema)}>
                <option value="rund">Rundt</option><option value="skarp">Skarpt</option>
              </select>
            </label>
            <label>Språk
              <select value={sprak} onChange={(e) => settSprak(e.target.value as Sprak)}>
                <option value="nb">Norsk</option><option value="en">English</option>
              </select>
            </label>
            <label>Neste svar
              <select value={utfall} onChange={(e) => settUtfall(e.target.value as Utfall)}>
                <option value="svar">Kommer som det skal</option><option value="brutt">Brytes av</option>
                <option value="langt">Blir for langt</option><option value="feil">Serveren er nede</option>
                <option value="mange">For mange spørsmål</option>
              </select>
            </label>
          </fieldset>
          <h1>{s.tittel}</h1>
          <p>{s.ingress}</p>
          {s.deler.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}
        </div>
      </div>
      <GjestePanel key={sprak} kobling={send} tekster={TEKSTER[sprak]} sprak={sprak} startforslag={FORSLAG[sprak]}
        lagring={`demo-${sprak}`} onHendelse={(h) => hendelser.push(h)} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Demo /></StrictMode>);
