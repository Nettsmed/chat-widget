// Demo page for the reading format: an invented agreement and an invented help article (`npm run demo`, /lese.html).
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Lesehjelp, LESE_NORSK, type LesehjelpHandle } from "../lese";
import "../lese/lese.css";
import { DOKER, type Del, type Dok, type DokId } from "./lese-innhold";
import { lagSend, type Utfall } from "./lese-rute";
import "./lese-side.css";

const UTFALL: [Utfall, string][] = [["svar", "Svar: vanlig"], ["brutt", "Svar: brytes"], ["feil", "Svar: feiler"]];

/** The numbered point (or the section) the marked text starts in. */
const sted = (range: Range): string => {
  const n = range.startContainer;
  return (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>("[data-sted]")?.dataset.sted ?? "";
};

function visSted(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const rolig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: rolig ? "auto" : "smooth" });
  el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
  el.classList.remove("blink");
  requestAnimationFrame(() => el.classList.add("blink"));
  setTimeout(() => el.classList.remove("blink"), 2400);
}

function Seksjon({ del, avtale }: { del: Del; avtale: boolean }) {
  const Liste = del.steg ? "ol" : "div";
  return (
    <section data-sted={del.id}>
      <h2>{del.tittel}</h2>
      <Liste className={avtale ? "punkter" : undefined}>
        {del.punkter.map((p) => {
          const tall = avtale ? <span className="nr">{p.id.slice(1).replace("-", ".")}</span> : null;
          return del.steg
            ? <li key={p.id} id={p.id} data-sted={p.id}>{p.tekst}</li>
            : <p key={p.id} id={p.id} data-sted={p.id}>{tall}{avtale ? <span>{p.tekst}</span> : p.tekst}</p>;
        })}
      </Liste>
    </section>
  );
}

/** The agreement's field at the foot. It gives way to the signing and to an open panel. */
function Felt({ dok, sporr, apne, skjult }: { dok: Dok; sporr: (t: string) => void; apne: () => void; skjult: boolean }) {
  const [tekst, sett] = useState("");
  const [parkert, settParkert] = useState(false);
  useEffect(() => {
    const mal = document.querySelector("[data-signering]");
    if (!mal) return;
    const io = new IntersectionObserver(([e]) => settParkert(!!e?.isIntersecting));
    io.observe(mal);
    return () => io.disconnect();
  }, []);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (tekst.trim()) sporr(tekst.trim()); else apne();
    sett("");
  };
  return (
    <form className="felt" onSubmit={send} inert={skjult || parkert} data-borte={skjult || parkert ? "" : undefined}>
      <input id="sporrefelt" value={tekst} onChange={(e) => sett(e.target.value)} placeholder={dok.panel.plassholder}
        aria-label={dok.panel.plassholder} autoComplete="off" enterKeyHint="send" />
      <kbd>⌘J</kbd>
      <button type="submit" aria-label="Send">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
      </button>
    </form>
  );
}

function Dokument({ id, utfall }: { id: DokId; utfall: () => Utfall }) {
  const dok = DOKER[id];
  const ark = useRef<HTMLElement>(null);
  const hjelp = useRef<LesehjelpHandle>(null);
  const [apen, settApen] = useState(false);
  const [melding, settMelding] = useState("");
  const send = useMemo(() => lagSend(dok, utfall), [dok, utfall]);
  const tekster = useMemo(() => ({ ...LESE_NORSK, ...dok.panel }), [dok]);
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "j") return;
      e.preventDefault();
      if (!e.repeat) hjelp.current?.veksle();
    };
    document.addEventListener("keydown", tast);
    return () => document.removeEventListener("keydown", tast);
  }, []);
  // Links in an answer point back into the text, or on to a person.
  const lenke = useCallback((href: string) => {
    if (href === "#menneske") {
      settMelding(`«${dok.menneske}» virker ikke i demoen. I den ekte løsningen sendes spørsmålet ditt videre.`);
      setTimeout(() => settMelding(""), 5000);
      return;
    }
    if (matchMedia("(max-width: 759.98px)").matches) hjelp.current?.veksle();
    setTimeout(() => visSted(href.slice(1)), 60);
  }, [dok]);
  useEffect(() => {
    const klikk = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>(".cw-bar-svar a[href^='#']");
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      const iKort = !!a.closest(".cw-inline-kort");
      const href = a.getAttribute("href")!;
      if (iKort && href !== "#menneske") visSted(href.slice(1)); else lenke(href);
    };
    document.addEventListener("click", klikk, true);
    return () => document.removeEventListener("click", klikk, true);
  }, [lenke]);
  const avtale = id === "avtale";
  return (
    <div className="flate" data-dok={id}>
      <article ref={ark} className="ark">
        <header>
          <p className="linje">{dok.linje}</p>
          <h1>{dok.tittel}</h1>
          <p className="tips">
            <span className="mus">Marker tekst for å spørre om den.</span>
            <span className="finger">Hold fingeren på et ord for å markere og spørre.</span>
            {avtale ? null : <button type="button" className="spor" onClick={() => hjelp.current?.apne()}>Spør KI</button>}
          </p>
        </header>
        {dok.deler.map((d) => <Seksjon key={d.id} del={d} avtale={avtale} />)}
        <footer {...(avtale ? { "data-signering": "" } : {})}>{dok.slutt}</footer>
        <Lesehjelp ref={hjelp} dokument={ark} send={send} handlinger={dok.handlinger} startforslag={dok.start}
          tekster={tekster} sted={sted} onApen={settApen} />
      </article>
      {avtale ? (
        <Felt dok={dok} skjult={apen} apne={() => hjelp.current?.apne()} sporr={(t) => hjelp.current?.sporr(t)} />
      ) : null}
      <p className="melding" role="status" data-vis={melding ? "" : undefined}>{melding}</p>
    </div>
  );
}

function Demo() {
  const fraHash = (): DokId => (location.hash === "#hjelp" ? "hjelp" : "avtale");
  const [id, settId] = useState<DokId>(fraHash);
  const [utfall, settUtfall] = useState<Utfall>("svar");
  const naa = useRef(utfall);
  naa.current = utfall;
  const les = useCallback(() => naa.current, []);
  const velg = (d: DokId) => { settId(d); history.replaceState(null, "", `#${d}`); scrollTo(0, 0); };
  return (
    <>
      <div className="stripe">
        <nav aria-label="Dokument">
          {(Object.keys(DOKER) as DokId[]).map((d) => (
            <button key={d} type="button" aria-pressed={d === id} onClick={() => velg(d)}>{DOKER[d].navn}</button>
          ))}
        </nav>
        <label htmlFor="utfall"><span className="sr">Svaret i demoen</span>
          <select id="utfall" value={utfall} onChange={(e) => settUtfall(e.target.value as Utfall)}>
            {UTFALL.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
        <p>Demo med ferdigskrevne svar</p>
      </div>
      <Dokument key={id} id={id} utfall={les} />
    </>
  );
}

const rot = document.getElementById("root");
if (rot) createRoot(rot).render(<StrictMode><Demo /></StrictMode>);
