// Demo page: a fake app with the bar at the bottom. `npm run demo` serves it; `?scenario=` picks the next answer.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AiBar, KontekstTast, erKontekstTast, erMac, jobbTilSamtale, lagSamtaleLager, useErMobil, useKontekstRad,
  type AiBarHandle, type BarTraad, type HistorikkKilde, type HistorikkRad, type SamtaleLager, type KontekstElement,
  type RenderData,
} from "../bar";
import "../bar/bar.css";
import { erGrafData, GRAF_DEL } from "../kjerne/graf";
import { Graf, type GrafTekster } from "../klosser/graf-inngang";
import "../klosser/graf.css";
import { lagSend, RADER, SCENARIOER, tolkKommando, type DemoKontekst, type Oppgave, type Scenario } from "./data";
import { Dikter, MenyKnapp, NyKnapp, Nylige, useSamtaler } from "./Mobil";
import { useUtseende, UTSEENDE } from "./Utseende";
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

/** `?egenside=1` gives the conversation the button to a page of its own, and `?egenside=side` starts there. */
const EGEN_SIDE = new URLSearchParams(location.search).get("egenside");

/** `?historikk=9` gives nine earlier conversations, one more day back for each. `&hent=feil` cannot read them. */
const TIDLIGERE = Number(new URLSearchParams(location.search).get("historikk")) || 0;
const SPURT = [
  "Hva haster i dag?", "Oppsummer kvartalsmøtet", "Hvilke kunder har ikke svart på tilbudet vi sendte før jul?",
  "Finn ledige rom neste uke", "Hvor mye tid brukte vi på nettbutikken?", "Hvem er ansvarlig for årsmøtet?",
];

/** The app's side of the history: where conversations are kept. Here a list in memory. */
function useDemoHistorikk(vis: (t: BarTraad) => void): HistorikkKilde | undefined {
  const [rader] = useState<HistorikkRad[]>(() => Array.from({ length: TIDLIGERE }, (_, i) => ({
    id: `gammel-${i}`, tittel: SPURT[i % SPURT.length]!, sist: Date.now() - i * 86_400_000 - 60_000,
    sokbar: i === 3 ? "og hvilke av dem har projektor" : "",
  })));
  const siste = useRef(vis);
  siste.current = vis;
  return useMemo(() => (TIDLIGERE ? {
    hent: async () => {
      await new Promise((f) => { setTimeout(f, 150); });
      if (new URLSearchParams(location.search).get("hent") === "feil") throw new Error("503");
      return [...rader];
    },
    apne: async (id) => {
      await new Promise((f) => { setTimeout(f, 150); });
      const r = rader.find((x) => x.id === id)!;
      siste.current({ id, turer: [{ id: `${id}-1`, sporsmal: r.tittel, statuser: [], tekst: `Svaret på «${r.tittel}».`, data: [], tilstand: "ferdig" }] });
    },
    ny: () => siste.current({ id: crypto.randomUUID(), turer: [] }),
    slett: async (id) => { rader.splice(rader.findIndex((r) => r.id === id), 1); },
  } : undefined), [rader]);
}

const START: Oppgave = {
  id: "TSK-22683", navn: "Prototype felles AI-UI/UX: Utsikt først, så felles kode", status: "Next action",
  review: "–", pri: "Middels",
};

const forsteScenario = (): Scenario => {
  const s = new URLSearchParams(location.search).get("scenario");
  return SCENARIOER.some(([k]) => k === s) ? (s as Scenario) : UTSEENDE ? "kode" : "normal";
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
  <div className="demo-card"><button type="button" className={UTSEENDE ? "demo-knapp demo-liten cw-bar-treff" : "demo-knapp"}>{String(del.verdi)}</button></div>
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

/** `?flyt=1`: the conversation as a card over the page (`traadKort`). */
const FLYT = new URLSearchParams(location.search).has("flyt");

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
  const [apnet, settApnet] = useState<BarTraad>({ turer: [] });
  const historikk = useDemoHistorikk((t) => { bar.current?.stopp(); settApnet(t); });
  const lager = useMemo(() => {
    const l = JOBBER || FERDIG ? lagDemoLager() : null;
    // For the probes: they start a second conversation without a ☰ menu.
    (window as { demoLager?: SamtaleLager | null }).demoLager = l;
    return l;
  }, []);
  const [dekket, settDekket] = useState(0);
  const utseende = useUtseende(bar, mobil);
  const [nylige, settNylige] = useState(false);
  const [side, settSide] = useState(EGEN_SIDE === "side");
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
        {side ? <button type="button" className="demo-tilbake" onClick={() => settSide(false)}>Tilbake</button> : null}
        <div className="demo-scroll" hidden={side} style={{ scrollPaddingBottom: dekket }}>
          <OppgaveVisning oppgave={oppgave} />
          <Rader rader={rader} valgte={valgte} veksle={veksle} />
          <div style={{ height: dekket }} />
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
          {...(historikk ? { historikk, traad: apnet, onTraadEndret: settApnet }
            : lager ? { samtaler: lager } : { traad: samtaler.traad, onTraadEndret: samtaler.lagre })}
          {...(FLYT ? { traadKort: {
            hode: <span>Samtale</span>, onHoyde: settDekket,
            verktoy: <button type="button" className="cw-bar-icon" aria-label="Ny samtale">+</button>,
            skjult: <button type="button" className="demo-skjult" onClick={() => bar.current?.apne()}>Vis samtalen</button>,
          } } : {})}
          visning={side ? "side" : "bar"}
          tom={<p>Hva lurer du på?</p>}
          onVelgSamtale={samtaler.velg}
          {...(EGEN_SIDE ? { onEgenSide: () => settSide(true) } : {})}
          storreKnapp={new URLSearchParams(location.search).get("storre") !== "0"}
          onApenEndret={samtaler.apenEndret}
          startforslag={STARTFORSLAG}
          feltVerktoy={mobil ? <Dikter bar={bar} /> : null}
          {...(historikk ? {} : {
            arkVenstre: <MenyKnapp antall={venter} onClick={() => { bar.current?.lukk(); settNylige(true); }} />,
            arkHoyre: <NyKnapp onClick={() => { if (lager) lager.ny(); else samtaler.ny(); bar.current?.fokuser(); }} />,
          })}
          {...utseende.props}
        />
        {utseende.bolge}
        {nylige ? (
          <Nylige samtaler={samtaler} bar={bar} lukk={() => settNylige(false)} />
        ) : null}
      </main>
    </div>
  );
}

const rot = document.getElementById("root");
if (rot) createRoot(rot).render(<Demo />);
