// Demo page: a fake app with the bar at the bottom. `npm run demo` serves it; `?scenario=` picks the next answer.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AiBar, KontekstTast, erKontekstTast, erMac, jobbTilSamtale, lagSamtaleLager, useErMobil, useKontekstRad,
  type AiBarHandle, type SamtaleLager, type KontekstElement, type RenderData,
} from "../bar";
import "../bar/bar.css";
import { erGrafData, GRAF_DEL } from "../kjerne/graf";
import { Graf, type GrafTekster } from "../klosser/graf-inngang";
import "../klosser/graf.css";
import { lagSend, RADER, SCENARIOER, tolkKommando, type DemoKontekst, type Oppgave, type Scenario } from "./data";
import { Dikter, MenyKnapp, NyKnapp, Nylige, useSamtaler } from "./Mobil";
import "./tokens.css";

const FORSLAG_ANTALL = Number(new URLSearchParams(location.search).get("forslag")) || 0;
/** `?forslag=9` tries many long suggestions. */
const STARTFORSLAG = FORSLAG_ANTALL
  ? Array.from({ length: FORSLAG_ANTALL }, (_, i) => `Et ganske langt forslag nummer ${i + 1}`)
  : ["w fre", "pri høy", "Hva er neste steg?"];

/** `?mobil=960` tries another breakpoint, as an app sets with `mobilBredde`. */
const MOBIL_BREDDE = Number(new URLSearchParams(location.search).get("mobil")) || 760;

/**
 * `?jobber=3` runs the bar on a conversation store with three answers that run in the background (`&ferdig=1` adds one
 * that ended unread). Without it the bar is controlled by the demo's own thread, as before.
 */
const JOBBER = Number(new URLSearchParams(location.search).get("jobber")) || 0;
const FERDIG = Number(new URLSearchParams(location.search).get("ferdig")) || 0;
const TITLER = [
  "Oppsummer kvartalsmøtet", "Finn ledige rom neste uke", "Sammenlign tilbudene fra tre leverandører",
  "Skriv svar til henvendelsen om prislisten", "Gå gjennom innkomne saker fra uke 51",
];

/** The demo's own store, seeded the way an app hands jobs back after a reload. */
function lagDemoLager(): SamtaleLager {
  const lager = lagSamtaleLager();
  const naa = Date.now();
  lager.leggInn([
    ...Array.from({ length: JOBBER }, (_, i) => jobbTilSamtale({
      id: `jobb-${i}`, sporsmal: TITLER[i % TITLER.length]!, turId: `m-${i}`, status: "running",
      start: naa - (i + 1) * 47_000,
    })),
    ...Array.from({ length: FERDIG }, (_, i) => jobbTilSamtale({
      id: `ferdig-${i}`, sporsmal: `Utkast til referat ${i + 1}`, turId: `f-${i}`, status: "done", tekst: "Ferdig.",
      start: naa - 300_000, lest: false,
    })),
  ]);
  return lager;
}

const START: Oppgave = {
  id: "TSK-22683", navn: "Prototype felles AI-UI/UX: Utsikt først, så felles kode", status: "Next action",
  review: "–", pri: "Middels",
};

const forsteScenario = (): Scenario => {
  const s = new URLSearchParams(location.search).get("scenario");
  return SCENARIOER.some(([k]) => k === s) ? (s as Scenario) : "normal";
};

const GRAF_TEKSTER: GrafTekster = {
  visTabell: "Vis tallene",
  ingenVerdi: "Ingen tall",
  utvalg: (vist, totalt) => `Viser ${vist} av ${totalt}.`,
};

/** The app draws its own `data` parts; the package only gives them a slot. */
const renderData: RenderData = (del) => (del.navn === GRAF_DEL ? (
  erGrafData(del.verdi) ? <Graf graf={del.verdi} sprak="nb-NO" tekster={GRAF_TEKSTER} /> : null
) : del.navn === "forslag" ? (
  // A filled button with the app's own class, in a CSS layer as Tailwind's are: the bar must leave its colour alone.
  <div className="demo-card"><button type="button" className="demo-knapp">{String(del.verdi)}</button></div>
) : (
  <div className="demo-card">
    <small>{del.navn === "oppgaver" ? "Oppgaver svaret bygger på" : del.navn}</small>
    <ul>{(del.verdi as string[]).map((id) => <li key={id}>{id}</li>)}</ul>
  </div>
));

const OppgaveVisning = ({ oppgave }: { oppgave: DemoKontekst["oppgave"] }) => (
  <section className="demo-view">
    <h1>{oppgave.navn}</h1>
    <dl className="demo-props">
      <dt>Status</dt><dd>{oppgave.status}</dd>
      <dt>Review</dt><dd>{oppgave.review}</dd>
      <dt>Prioritet</dt><dd>{oppgave.pri}</dd>
    </dl>
  </section>
);

/** `?chips=3` starts with the first three rows as chips; `?chips=TSK-108,TSK-103` names them. */
const FORSTE_VALGTE = ((chips: string) => (/^\d+$/.test(chips)
  ? RADER.slice(0, Number(chips)).map((r) => r.id)
  : chips.split(",").filter((id) => RADER.some((r) => r.id === id))))(
  new URLSearchParams(location.search).get("chips") ?? "",
);

/** `?kort=1` gives every chip its reference as the short text. */
const KORT = new URLSearchParams(location.search).has("kort");

const tilChip = (r: Oppgave): KontekstElement => ({
  id: r.id, label: `${r.id} ${r.navn}`, ...(KORT ? { kort: r.id } : {}),
});

type RaderProps = {
  rader: readonly Oppgave[];
  valgte: readonly KontekstElement[];
  veksle: (id: string) => void;
};

/** The app's rows. The package gives the mark, the key hint and the flash; the app binds ⌘E and owns which rows. */
function Rader({ rader, valgte, veksle }: RaderProps) {
  const merke = useKontekstRad(valgte);
  const over = useRef<string | null>(null);
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (!erKontekstTast(e)) return;
      const id = over.current ?? (document.activeElement as HTMLElement | null)?.dataset.rad;
      if (!id) return;
      e.preventDefault();
      veksle(id);
    };
    document.addEventListener("keydown", tast);
    return () => document.removeEventListener("keydown", tast);
  }, [veksle]);
  return (
    <section className="demo-view demo-rader">
      <h2>I dag</h2>
      <p>
        Hold over en rad og trykk <kbd>{erMac() ? "⌘E" : "Ctrl+E"}</kbd> for å legge den til som kontekst, eller trykk på
        raden.
      </p>
      <div role="group" aria-label="Rader">
        {rader.map((r) => {
          const valgt = valgte.some((v) => v.id === r.id);
          return (
            <div key={r.id} className="demo-rad" role="checkbox" aria-checked={valgt} tabIndex={0} data-rad={r.id}
              aria-keyshortcuts={erMac() ? "Meta+E" : "Control+E"} {...merke(r.id)}
              onPointerEnter={() => { over.current = r.id; }} onPointerLeave={() => { over.current = null; }}
              onClick={() => veksle(r.id)}
              onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); veksle(r.id); } }}>
              <span className="demo-boks" aria-hidden="true">{valgt ? "✓" : ""}</span>
              <span className="demo-rad-navn"><small>{r.id}</small>{r.navn}</span>
              <span className="demo-rad-meta">{r.status === "Next action" ? "" : r.status}</span>
              <KontekstTast valgt={valgt} tast={erMac() ? "⌘E" : "Ctrl+E"} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Demo() {
  const [oppgave, settOppgave] = useState(START);
  const [scenario, settScenario] = useState(forsteScenario);
  const scenarioRef = useRef(scenario);
  scenarioRef.current = scenario;
  const send = useMemo(() => lagSend(() => scenarioRef.current), []);
  const bar = useRef<AiBarHandle>(null);
  const mobil = useErMobil(MOBIL_BREDDE);
  const samtaler = useSamtaler();
  const lager = useMemo(() => {
    const l = JOBBER || FERDIG ? lagDemoLager() : null;
    // For the probes: they start a second conversation without a ☰ menu.
    (window as { demoLager?: SamtaleLager | null }).demoLager = l;
    return l;
  }, []);
  const [nylige, settNylige] = useState(false);
  const { alle, status } = samtaler;
  const venter = alle.filter((t) => status(t) === "Ferdig, ikke lest").length;
  const [rader, settRader] = useState(RADER);
  const [valgteIder, settValgteIder] = useState<readonly string[]>(FORSTE_VALGTE);
  const valgte = valgteIder.flatMap((id) => rader.filter((r) => r.id === id).map(tilChip));
  const veksle = (id: string) =>
    settValgteIder((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const kontekst: DemoKontekst = {
    oppgave, endre: (f) => settOppgave(f), rader,
    endreRader: (ider, f) => settRader((r) => r.map((x) => (ider.includes(x.id) ? f(x) : x))),
    gjenopprettRader: (r) => settRader([...r]),
  };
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
        <div className="demo-scroll">
          <OppgaveVisning oppgave={oppgave} />
          <Rader rader={rader} valgte={valgte} veksle={veksle} />
        </div>
        <AiBar
          mobilBredde={MOBIL_BREDDE}
          tekster={{ mobilPilleKort: "Spør AI" }}
          tolkKommando={tolkKommando}
          send={send}
          kontekst={kontekst}
          kontekstChip={valgte.length ? undefined : <span className="cw-bar-chip">{oppgave.id}</span>}
          kontekstListe={valgte}
          onFjernKontekst={(id) => settValgteIder((v) => v.filter((x) => x !== id))}
          renderData={renderData}
          ref={bar}
          {...(lager ? { samtaler: lager } : { traad: samtaler.traad, onTraadEndret: samtaler.lagre })}
          onVelgSamtale={samtaler.velg}
          onApenEndret={samtaler.apenEndret}
          startforslag={STARTFORSLAG}
          feltVerktoy={mobil ? <Dikter bar={bar} /> : null}
          arkVenstre={<MenyKnapp antall={venter} onClick={() => { bar.current?.lukk(); settNylige(true); }} />}
          arkHoyre={<NyKnapp onClick={() => { if (lager) lager.ny(); else samtaler.ny(); bar.current?.fokuser(); }} />}
        />
        {nylige ? (
          <Nylige samtaler={samtaler} bar={bar} lukk={() => settNylige(false)} />
        ) : null}
      </main>
    </div>
  );
}

const rot = document.getElementById("root");
if (rot) createRoot(rot).render(<Demo />);
