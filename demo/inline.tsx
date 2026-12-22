// Demo page for the inline card: a plain `contenteditable`, to show that no editor library is needed.
// `npm run demo`, then /inline.html?scenario=normal|treg|feil|brudd|lang.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AiInline, FRI_HANDLING, type AiInlineHandle, type InlineEkstra, type InlineForslag, type InlineHandling,
  type InlineMarkering, type InlineUtfall,
} from "../bar";
import "../bar/bar.css";
import { lagInlineSend } from "./inline-data";
import { SCENARIOER, type Scenario } from "./data";
import "./tokens.css";
import "./inline.css";

const HANDLINGER: InlineHandling[] = [
  { id: "bedre", navn: "Skriv bedre" },
  { id: "kortere", navn: "Gjør kortere" },
  { id: "tone", navn: "Endre tone", under: [
    { id: "formell", navn: "Mer formell" }, { id: "vennlig", navn: "Vennligere" }, { id: "direkte", navn: "Mer direkte" },
  ] },
  { id: "forklar", navn: "Forklar", slag: "forklaring" },
];

const scenario = (new URLSearchParams(location.search).get("scenario") ?? "normal") as Scenario;
const send = lagInlineSend(() => scenario);

/** The marked text inside `dok`, with the live range as the app's own data. */
function lesMarkering(dok: HTMLElement): InlineMarkering<Range> | null {
  const valg = getSelection();
  if (!valg?.rangeCount || valg.isCollapsed || !dok.contains(valg.getRangeAt(0).commonAncestorContainer)) return null;
  const range = valg.getRangeAt(0).cloneRange();
  return { tekst: range.toString(), anker: () => range.getBoundingClientRect(), data: range };
}

/** Keeps the text visibly marked while the card has the focus. */
function vis(range: Range | null) {
  if (range) CSS.highlights.set("ai-markert", new Highlight(range));
  else CSS.highlights.delete("ai-markert");
}

function InlineDemo() {
  const dok = useRef<HTMLDivElement>(null);
  const ai = useRef<AiInlineHandle<Range>>(null);
  const [markering, settMarkering] = useState<InlineMarkering<Range> | null>(null);
  useEffect(() => {
    const les = () => { if (dok.current) settMarkering(lesMarkering(dok.current)); };
    document.addEventListener("selectionchange", les);
    return () => document.removeEventListener("selectionchange", les);
  }, []);

  /** One write to the document, and the undo that takes exactly that back. */
  const skriv = (f: InlineForslag<Range>, hvor: "erstatt" | "under"): InlineUtfall => {
    const el = dok.current;
    if (!el) return { ok: false, feil: "Teksten er borte." };
    const forut = el.innerHTML;
    if (hvor === "erstatt") {
      f.markering.data.deleteContents();
      f.markering.data.insertNode(document.createTextNode(f.tekst));
    } else {
      const p = document.createElement("p");
      p.textContent = f.tekst;
      const slutt = f.markering.data.endContainer;
      (slutt instanceof Element ? slutt : slutt.parentElement)?.closest("p")?.after(p);
    }
    return { ok: true, angre: () => { el.innerHTML = forut; } };
  };
  const ekstra: InlineEkstra<Range>[] = [
    { id: "under", navn: "Sett inn under", gjelder: "alle", kjor: (f) => skriv(f, "under") },
    { id: "be", navn: "Be om endring", felt: { plassholder: "Hva skal endres?" },
      kjor: (_f, instruks) => ({ igjen: { handling: FRI_HANDLING, instruks } }) },
  ];
  return (
    <div className="demo-inline">
      <nav>
        <b>Inline</b>
        {SCENARIOER.map(([k, navn]) => (
          <a key={k} href={`?scenario=${k}`} aria-current={k === scenario ? "page" : undefined}>{navn}</a>
        ))}
      </nav>
      <main>
        <h1>Notat om flyt i teksten</h1>
        <div className="demo-ramme">
          <div ref={dok} className="demo-dok" contentEditable suppressContentEditableWarning spellCheck={false}
            role="textbox" aria-multiline="true" aria-label="Tekst"
            // What the user types makes the open card and the undo stale. The demo's own writes fire no `input`.
            onInput={() => { ai.current?.lukk(); ai.current?.fjernAngre(); }}>
            <p>Marker et avsnitt eller noen ord, og trykk på knappen eller ⌘J.</p>
            <p id="mal">vi ønsker jo ogås å kunne bruke ai inline. altså når en teskt er meartert etssted, trykker vi
              på knappen og skriver hva som skal endres.</p>
            <p>Kortet viser hva som fjernes og hva som legges til. Ingenting endres før du godtar.</p>
          </div>
          <AiInline ref={ai} markering={markering} handlinger={HANDLINGER} send={send} ekstra={ekstra}
            godta={(f) => skriv(f, "erstatt")}
            onApenEndret={(apen, { markering: m, fokus }) => {
              vis(apen ? m.data : null);
              if (!apen && fokus) dok.current?.focus({ preventScroll: true });
            }} />
        </div>
      </main>
    </div>
  );
}

const rot = document.getElementById("root");
if (rot) createRoot(rot).render(<InlineDemo />);
