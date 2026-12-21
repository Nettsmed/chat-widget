// Demo page: a fake app with the bar at the bottom. `npm run demo` serves it; `?scenario=` picks the next answer.
import { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AiBar, useErMobil, type AiBarHandle, type RenderData } from "../bar";
import "../bar/bar.css";
import { lagSend, SCENARIOER, tolkKommando, type DemoKontekst, type Oppgave, type Scenario } from "./data";
import { Dikter, MenyKnapp, NyKnapp, Nylige, useSamtaler } from "./Mobil";
import "./tokens.css";

const STARTFORSLAG = ["w fre", "pri høy", "Hva er neste steg?"];

const START: Oppgave = {
  id: "TSK-22683", navn: "Prototype felles AI-UI/UX: Utsikt først, så felles kode", status: "Next action",
  review: "–", pri: "Middels",
};

const forsteScenario = (): Scenario => {
  const s = new URLSearchParams(location.search).get("scenario");
  return SCENARIOER.some(([k]) => k === s) ? (s as Scenario) : "normal";
};

/** The app draws its own `data` parts; the package only gives them a slot. */
const renderData: RenderData = (del) => (
  <div className="demo-card">
    <small>{del.navn === "oppgaver" ? "Oppgaver svaret bygger på" : del.navn}</small>
    <ul>{(del.verdi as string[]).map((id) => <li key={id}>{id}</li>)}</ul>
  </div>
);

function Demo() {
  const [oppgave, settOppgave] = useState(START);
  const [scenario, settScenario] = useState(forsteScenario);
  const scenarioRef = useRef(scenario);
  scenarioRef.current = scenario;
  const send = useMemo(() => lagSend(() => scenarioRef.current), []);
  const bar = useRef<AiBarHandle>(null);
  const mobil = useErMobil(760);
  const samtaler = useSamtaler();
  const [nylige, settNylige] = useState(false);
  const { alle, status } = samtaler;
  const venter = alle.filter((t) => status(t) === "Ferdig, ikke lest").length;
  const kontekst: DemoKontekst = { oppgave, endre: (f) => settOppgave(f) };
  return (
    <div className="demo-app">
      <nav className="demo-nav" aria-label="Demo">
        <div className="demo-logo">Utsikt</div>
        <span>I dag</span>
        <span>{oppgave.id}</span>
        <label htmlFor="scenario">Scenario for neste svar</label>
        <select id="scenario" value={scenario} onChange={(e) => settScenario(e.target.value as Scenario)}>
          {SCENARIOER.map(([k, navn]) => <option key={k} value={k}>{navn}</option>)}
        </select>
      </nav>
      <main className="demo-main">
        <section className="demo-view">
          <h1>{oppgave.navn}</h1>
          <dl className="demo-props">
            <dt>Status</dt><dd>{oppgave.status}</dd>
            <dt>Review</dt><dd>{oppgave.review}</dd>
            <dt>Prioritet</dt><dd>{oppgave.pri}</dd>
          </dl>
        </section>
        <AiBar
          tolkKommando={tolkKommando}
          send={send}
          kontekst={kontekst}
          kontekstChip={<span className="cw-bar-chip">{oppgave.id}</span>}
          renderData={renderData}
          ref={bar}
          traad={samtaler.traad}
          onTraadEndret={samtaler.lagre}
          onVelgSamtale={samtaler.velg}
          onApenEndret={samtaler.apenEndret}
          startforslag={STARTFORSLAG}
          feltVerktoy={mobil ? <Dikter bar={bar} /> : null}
          arkVenstre={<MenyKnapp antall={venter} onClick={() => { bar.current?.lukk(); settNylige(true); }} />}
          arkHoyre={<NyKnapp onClick={() => { samtaler.ny(); bar.current?.fokuser(); }} />}
        />
        {nylige ? (
          <Nylige samtaler={samtaler}
            velg={(id) => { samtaler.velg(id); settNylige(false); bar.current?.apne(); }}
            ny={() => { samtaler.ny(); settNylige(false); bar.current?.fokuser(); }} />
        ) : null}
      </main>
    </div>
  );
}

const rot = document.getElementById("root");
if (rot) createRoot(rot).render(<Demo />);
