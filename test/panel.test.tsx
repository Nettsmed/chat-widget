// @vitest-environment jsdom
// The guest panel: what a visitor can do, what is kept in the tab, and what a site is told.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, StrictMode } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { GjestePanel, PANEL_ENGELSK, PANEL_NORSK, type GjestePanelProps, type PanelTekster } from "../panel";
import type { BarHendelse, Send } from "../kjerne";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEKSTER: PanelTekster = {
  ...PANEL_NORSK, knapp: "Spør oss", tittel: "Spør gården", hilsen: "Hei fra gården", plassholder: "Skriv et spørsmål",
  bunntekst: "Svarene lages av KI",
};
const NOKKEL = "cw-panel:samtale";

/** A route the test answers for, one event at a time. */
function lagRute() {
  type Kall = { sporsmal: string; historikk: number; signal: AbortSignal; gi: (h: BarHendelse) => Promise<void>; slutt: () => Promise<void> };
  const kall: Kall[] = [];
  const send: Send<null> = async function* (melding, _k, signal) {
    const ko: (BarHendelse | null)[] = [];
    let vekk = () => {};
    const legg = async (h: BarHendelse | null) => { await act(async () => { ko.push(h); vekk(); await Promise.resolve(); }); };
    kall.push({ sporsmal: melding.tekst, historikk: melding.historikk.length, signal, gi: legg, slutt: () => legg(null) });
    signal.addEventListener("abort", () => vekk());
    while (!signal.aborted) {
      const h = ko.shift();
      if (h === null) return;
      if (h) yield h;
      else await new Promise<void>((f) => { vekk = f; });
    }
  };
  return { kall, send, siste: () => kall.at(-1)! };
}

let rot: Root;
let vert: HTMLDivElement;
let rute: ReturnType<typeof lagRute>;
let smal = false;

const vis = async (o: Partial<GjestePanelProps> = {}) => act(async () => {
  rot.render(<GjestePanel kobling={rute.send} tekster={TEKSTER} sprak="nb" {...o} />);
});
/** The visitor goes to another page: everything mounted is gone, the tab's storage is not. */
async function nySide(o: Partial<GjestePanelProps> = {}) {
  await act(async () => { window.dispatchEvent(new Event("pagehide")); rot.unmount(); });
  rot = createRoot(vert);
  await vis(o);
}
const finn = <T extends Element = HTMLElement>(velger: string) => vert.querySelector<T>(velger);
const knapp = (navn: string) => [...vert.querySelectorAll("button")]
  .find((b) => (b.getAttribute("aria-label") ?? b.textContent) === navn)!;
const trykk = async (el: HTMLElement) => act(async () => { el.focus(); el.click(); });
const felt = () => finn<HTMLTextAreaElement>("textarea")!;
const apne = () => trykk(finn(".cw-panel-knapp")!);
const boks = () => finn('[role="dialog"]');
async function skriv(tekst: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(felt(), tekst);
    felt().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
/** A closed panel has no field: what was written is still there when it opens. */
const skrivTomt = async () => { await apne(); await skriv(""); await trykk(knapp("Lukk")); };
const tast = async (el: Element, key: string, o: KeyboardEventInit = {}) => act(async () => {
  el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...o }));
});
const spor = async (tekst: string) => { await skriv(tekst); await tast(felt(), "Enter"); };

beforeEach(() => {
  smal = false;
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("max-width") ? smal : media.includes("reduced-motion"), media,
    addEventListener: () => {}, removeEventListener: () => {},
  }));
  sessionStorage.clear();
  rute = lagRute();
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});
afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("open and close", () => {
  it("is a named button until it is pressed, and says it opens a dialog", async () => {
    await vis();
    expect(boks()).toBeNull();
    expect(finn(".cw-panel-knapp")!.textContent).toBe("Spør oss");
    expect(finn(".cw-panel-knapp")!.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("on a computer the field takes the focus, and Esc gives it back to the button", async () => {
    await vis();
    await apne();
    expect(boks()!.getAttribute("aria-label")).toBe("Spør gården");
    expect(boks()!.hasAttribute("aria-modal")).toBe(false);
    expect(document.activeElement).toBe(felt());
    expect(finn(".cw-panel-knapp")).toBeNull();
    await tast(felt(), "Escape");
    expect(boks()).toBeNull();
    expect(document.activeElement).toBe(finn(".cw-panel-knapp"));
  });

  it("on a phone the sheet takes the focus, so no keyboard comes over the greeting", async () => {
    smal = true;
    await vis();
    await apne();
    expect(boks()!.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(boks());
    await trykk(knapp("Lukk"));
    expect(document.activeElement).toBe(finn(".cw-panel-knapp"));
  });

  it("Esc works at once when the focus went away with a pressed button, and never reaches the site", async () => {
    const site = vi.fn();
    window.addEventListener("keydown", site);
    await vis();
    await apne();
    await act(async () => (document.activeElement as HTMLElement).blur());
    expect(document.activeElement).toBe(document.body);
    await tast(document.body, "Escape");
    expect(boks()).toBeNull();
    expect(site).not.toHaveBeenCalled();
    // Closed, or pressed in the site's own field: the key is the site's.
    await tast(finn(".cw-panel-knapp")!, "Escape");
    expect(site).toHaveBeenCalledTimes(1);
    await apne();
    const sitens = document.body.appendChild(document.createElement("input"));
    await tast(sitens, "Escape");
    expect(boks()).not.toBeNull();
    expect(site).toHaveBeenCalledTimes(2);
    window.removeEventListener("keydown", site);
  });

  it("an open sheet stays one when the phone turns, and an open panel when the window shrinks", async () => {
    for (const foer of [true, false]) {
      smal = foer;
      await vis();
      await apne();
      await skriv("Halvt skrevet");
      await act(async () => felt().focus());
      smal = !foer;
      await vis({ className: `ny-${foer}` });
      expect(boks()!.hasAttribute("aria-modal")).toBe(foer);
      expect(felt().value).toBe("Halvt skrevet");
      expect(document.activeElement).toBe(felt());
      await trykk(knapp("Lukk"));
      await skrivTomt();
    }
  });

  it("Esc that ends an IME composition leaves the panel open", async () => {
    await vis();
    await apne();
    await tast(felt(), "Escape", { isComposing: true });
    expect(boks()).not.toBeNull();
  });
});

describe("asking", () => {
  it("shows the greeting and suggestions first, and a press on one asks it", async () => {
    await vis({ startforslag: ["Er det ledig?", { tekst: "Hvordan kommer vi til gården?", etikett: "Veien hit" }] });
    await apne();
    expect(vert.textContent).toContain("Hei fra gården");
    await trykk(knapp("Veien hit"));
    expect(rute.siste().sporsmal).toBe("Hvordan kommer vi til gården?");
    expect(vert.textContent).not.toContain("Hei fra gården");
    expect(document.activeElement).toBe(felt());
  });

  it("an answer grows as it comes, and Send is back when it is done", async () => {
    await vis();
    await apne();
    await spor("  Er det ledig?  ");
    expect(rute.siste().sporsmal).toBe("Er det ledig?");
    expect(felt().value).toBe("");
    expect(finn(".cw-bar-steps")!.textContent).toBe("Tenker …");
    await rute.siste().gi({ type: "status", tekst: "Ser etter ledige netter …" });
    await rute.siste().gi({ type: "tekst", delta: "Ja, " });
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja,");
    expect(knapp("Stopp")).toBeDefined();
    await rute.siste().gi({ type: "tekst", delta: "to hus." });
    await rute.siste().gi({ type: "ferdig" });
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja, to hus.");
    expect(knapp("Send")).toBeDefined();
    expect(finn(".cw-bar-composer [role=status]")!.textContent).toBe("Ja, to hus.");
  });

  it("the next question is sent with the conversation so far", async () => {
    await vis();
    await apne();
    await spor("En");
    await rute.siste().gi({ type: "tekst", delta: "Svar" });
    await rute.siste().gi({ type: "ferdig" });
    await spor("To");
    expect(rute.siste()).toMatchObject({ sporsmal: "To", historikk: 2 });
  });

  it("Enter with nothing written, a held Enter and Shift+Enter ask nothing", async () => {
    await vis();
    await apne();
    await tast(felt(), "Enter");
    await skriv("Hei");
    await tast(felt(), "Enter", { shiftKey: true });
    await tast(felt(), "Enter", { repeat: true });
    await tast(felt(), "Enter", { isComposing: true });
    expect(rute.kall).toHaveLength(0);
    expect(felt().value).toBe("Hei");
  });

  it("a question written while an answer runs stays in the field", async () => {
    await vis();
    await apne();
    await spor("En");
    await spor("To");
    expect(rute.kall).toHaveLength(1);
    expect(felt().value).toBe("To");
  });

  it("Stopp lets go of the connection and keeps what came", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "tekst", delta: "Ja, " });
    await trykk(knapp("Stopp"));
    expect(rute.siste().signal.aborted).toBe(true);
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja,");
    expect(vert.textContent).toContain("Stoppet");
    expect(document.activeElement).toBe(felt());
  });

  it("an error keeps the text that came and offers to try again", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "tekst", delta: "Ja, helgen" });
    await rute.siste().slutt();
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja, helgen");
    expect(finn(".cw-bar-error")!.textContent).toContain(PANEL_NORSK.brutt);
    await trykk(knapp("Prøv igjen"));
    expect(rute.kall).toHaveLength(2);
    expect(rute.siste().sporsmal).toBe("Er det ledig?");
    expect(document.activeElement).toBe(felt());
  });

  it("on a phone «Prøv igjen» leaves the focus in the sheet, and Tab from nowhere comes back to it", async () => {
    smal = true;
    await vis();
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "feil", melding: "Nede" });
    await act(async () => boks()!.focus());
    await trykk(knapp("Prøv igjen"));
    expect(document.activeElement).toBe(boks());
  });

  it("«Ny samtale» starts over, stops what runs and forgets the old one", async () => {
    await vis();
    await apne();
    expect(knapp("Ny samtale")).toBeUndefined();
    await spor("Er det ledig?");
    await trykk(knapp("Ny samtale"));
    expect(rute.siste().signal.aborted).toBe(true);
    expect(vert.textContent).toContain("Hei fra gården");
    expect(sessionStorage.getItem(NOKKEL)).not.toContain("Er det ledig?");
    expect(document.activeElement).toBe(felt());
    expect(finn(".cw-bar-composer [role=status]")!.textContent).toBe("");
    await spor("Badstua?");
    expect(rute.siste().historikk).toBe(0);
  });

  it("takes no more characters than the site has said, and never more than the server does", async () => {
    await vis();
    await apne();
    expect(felt().maxLength).toBe(2000);
    await vis({ maksTegn: 90_000 });
    expect(felt().maxLength).toBe(4000);
    await vis({ kobling: { url: "/x", grenser: { tegnPerMelding: 500 } } });
    expect(felt().maxLength).toBe(500);
  });
});

describe("closed while an answer runs", () => {
  it("the answer goes on, and the button says when it is ready", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await trykk(knapp("Lukk"));
    expect(rute.siste().signal.aborted).toBe(false);
    await rute.siste().gi({ type: "tekst", delta: "Ja" });
    await rute.siste().gi({ type: "ferdig" });
    expect(finn(".cw-panel-knapp")!.dataset.nytt).toBe("true");
    expect(finn(".cw-panel-knapp")!.textContent).toBe("Spør oss, svaret er klart");
    expect(finn(".cw-panel > [role=status]")!.textContent).toBe("Spør gården: svaret er klart");
    await apne();
    await trykk(knapp("Lukk"));
    expect(finn(".cw-panel-knapp")!.dataset.nytt).toBeUndefined();
  });

  it("one that broke off is not called ready", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "tekst", delta: "Ja, hel" });
    await trykk(knapp("Lukk"));
    await rute.siste().slutt();
    expect(finn(".cw-panel-knapp")!.textContent).toBe("Spør oss, svaret stoppet før det var ferdig");
    expect(finn(".cw-panel > [role=status]")!.textContent).toBe("Spør gården: svaret stoppet før det var ferdig");
  });

  it("the news is still there on the next page, and nothing old is read when the panel opens", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await trykk(knapp("Lukk"));
    await rute.siste().gi({ type: "tekst", delta: "Ja" });
    await rute.siste().gi({ type: "ferdig" });
    await nySide();
    expect(finn(".cw-panel-knapp")!.textContent).toBe("Spør oss, svaret er klart");
    await apne();
    expect(finn(".cw-bar-composer [role=status]")!.textContent).toBe("");
    await nySide();
    expect(finn(".cw-panel-knapp")).toBeNull();
  });

  it("the panel taken off the page lets go of the connection", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await act(async () => rot.unmount());
    expect(rute.siste().signal.aborted).toBe(true);
    rot = createRoot(vert);
  });
});

describe("the next page in the same tab", () => {
  async function ettSvar() {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "tekst", delta: "Ja, to hus." });
    await rute.siste().gi({ type: "ferdig" });
  }

  it("has the conversation and the open panel, and leaves the focus alone", async () => {
    await ettSvar();
    await nySide();
    expect(boks()).not.toBeNull();
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja, to hus.");
    expect(document.activeElement).toBe(document.body);
    await spor("Og badstua?");
    expect(rute.siste().historikk).toBe(2);
  });

  it("stays closed when it was closed, without news on the button", async () => {
    await ettSvar();
    await trykk(knapp("Lukk"));
    await nySide();
    expect(boks()).toBeNull();
    expect(finn(".cw-panel-knapp")!.dataset.nytt).toBeUndefined();
    await apne();
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja, to hus.");
  });

  it("on a phone the sheet does not come up over the new page", async () => {
    smal = true;
    await ettSvar();
    await nySide();
    expect(boks()).toBeNull();
    await apne();
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja, to hus.");
  });

  it("an answer that ran when the page went away says so and can be asked again", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "tekst", delta: "Ja, hel" });
    await nySide();
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja, hel");
    expect(finn(".cw-bar-error")!.textContent).toContain(PANEL_NORSK.brutt);
    await trykk(knapp("Prøv igjen"));
    expect(rute.kall).toHaveLength(2);
  });

  it("works in React's strict mode, where effects run twice", async () => {
    await ettSvar();
    await act(async () => rot.unmount());
    rot = createRoot(vert);
    await act(async () => rot.render(
      <StrictMode><GjestePanel kobling={rute.send} tekster={TEKSTER} sprak="nb" /></StrictMode>,
    ));
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja, to hus.");
    await spor("Og badstua?");
    await rute.siste().gi({ type: "tekst", delta: "Åpen." });
    expect(vert.textContent).toContain("Åpen.");
  });

  it("a visitor who asks nothing leaves nothing", async () => {
    await vis();
    await nySide();
    await apne();
    await nySide();
    expect(sessionStorage).toHaveLength(0);
  });

  it("the Back button brings this page as it was left, with what was asked since", async () => {
    await ettSvar();
    const lagret = JSON.parse(sessionStorage.getItem(NOKKEL)!) as { traad: { turer: object[] } };
    lagret.traad.turer.push({ ...lagret.traad.turer[0], id: "ny", sporsmal: "Og badstua?", tekst: "Den er åpen." });
    sessionStorage.setItem(NOKKEL, JSON.stringify(lagret));
    const vist = async (persisted: boolean) => act(async () => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));
    });
    await vist(false);
    expect(vert.textContent).not.toContain("Den er åpen.");
    sessionStorage.setItem(NOKKEL, JSON.stringify(lagret));
    await vist(true);
    expect(vert.textContent).toContain("Ja, to hus.");
    expect(vert.textContent).toContain("Den er åpen.");
    await spor("Pris?");
    expect(rute.siste().historikk).toBe(4);
  });

  it("the Back button does not bring back what was forgotten since, such as at a log out", async () => {
    await ettSvar();
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    sessionStorage.clear();
    await act(async () => { window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })); });
    expect(vert.textContent).not.toContain("Ja, to hus.");
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(sessionStorage).toHaveLength(0);
  });

  it("a tab that could keep nothing still has the conversation after Back", async () => {
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    await ettSvar();
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    await act(async () => { window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })); });
    full.mockRestore();
    expect(vert.textContent).toContain("Ja, to hus.");
  });

  it("another key without a new mount is another conversation, and neither is lost", async () => {
    await vis({ lagring: "en" });
    await apne();
    await spor("Free?");
    await vis({ lagring: "nb" });
    expect(vert.textContent).not.toContain("Free?");
    if (finn(".cw-panel-knapp")) await apne();
    await spor("Ledig?");
    expect(sessionStorage.getItem("cw-panel:en")).toContain("Free?");
    expect(sessionStorage.getItem("cw-panel:en")).not.toContain("Ledig?");
    expect(sessionStorage.getItem("cw-panel:nb")).toContain("Ledig?");
  });

  it("keeps the 20 newest questions", async () => {
    const turer = Array.from({ length: 25 }, (_, i) => ({ id: `t${i}`, sporsmal: `nr. ${i}.`, tekst: "x", tilstand: "ferdig", statuser: [], data: [] }));
    sessionStorage.setItem(NOKKEL, JSON.stringify({ v: 1, okt: "p-12345678", apen: false, traad: { id: "t", turer } }));
    await vis();
    await nySide();
    const igjen = (JSON.parse(sessionStorage.getItem(NOKKEL)!) as { traad: { turer: { id: string }[] } }).traad.turer;
    expect([igjen.length, igjen[0]!.id, igjen.at(-1)!.id]).toEqual([20, "t5", "t24"]);
  });

  it("keeps each language or panel under its own key, and nothing with `false`", async () => {
    await vis({ lagring: "en" });
    await apne();
    await spor("Free?");
    expect(sessionStorage.getItem("cw-panel:en")).toContain("Free?");
    await nySide({ lagring: false });
    sessionStorage.clear();
    await apne();
    await spor("Hemmelig?");
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(sessionStorage).toHaveLength(0);
  });

  it.each([
    ["not JSON", "{"], ["another shape", '{"v":1,"okt":"p-1","traad":{"id":"t","turer":[{"id":1}]}}'],
    ["another version", '{"v":0,"okt":"p-1","traad":{"id":"t","turer":[{"id":"a","sporsmal":"Gammelt","tekst":"x","tilstand":"ferdig","statuser":[],"data":[]}]}}'],
    ["a state nobody knows", '{"v":1,"okt":"p-1","traad":{"id":"t","turer":[{"id":"a","sporsmal":"Gammelt","tekst":"x","tilstand":"tull","statuser":[],"data":[]}]}}'],
    ["null", "null"],
  ])("starts empty when the tab holds %s", async (_navn, verdi) => {
    sessionStorage.setItem(NOKKEL, verdi);
    await vis();
    await apne();
    expect(vert.textContent).toContain("Hei fra gården");
  });

  it("lets nothing unknown through to what draws it", async () => {
    const tur = { id: "a", sporsmal: "Spurt", tekst: "Svart", tilstand: "feil", feil: {}, statuser: [{}, "Søkte"], data: [null, { navn: 3 }] };
    sessionStorage.setItem(NOKKEL, JSON.stringify({ v: 1, okt: "p-12345678", apen: true, traad: { id: "t", turer: [tur] } }));
    await vis({ renderData: (d) => <i>{d.navn}</i> });
    expect(finn(".cw-bar-steps")!.textContent).toBe("Søkte");
    expect(vert.querySelector("i")).toBeNull();
  });

  it("works in a browser that refuses storage", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    await vis();
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "tekst", delta: "Ja" });
    expect(finn(".cw-bar-svar")!.textContent).toBe("Ja");
  });
});

describe("the site's route", () => {
  const strom = (...deler: object[]) => new Response(
    deler.map((d) => `data: ${JSON.stringify(d)}\n\n`).join(""), { headers: { "Content-Type": "text/event-stream" } },
  );
  const svar = () => strom({ type: "text-start", id: "a" }, { type: "text-delta", id: "a", delta: "Ja" }, { type: "finish", finishReason: "stop" });

  it("gets the question, one session id for the conversation, and the page without its query", async () => {
    history.replaceState(null, "", "/overnatting/?bestilling=ABC123#rom");
    document.title = "Overnatting";
    const hent = vi.fn(async (_url: string, _init: RequestInit) => svar());
    vi.stubGlobal("fetch", hent);
    await vis({ kobling: { url: "/api/chat", felter: () => ({ sprak: "nb" }) } });
    await apne();
    await spor("Er det ledig?");
    await spor("Og badstua?");
    const kropper = hent.mock.calls.map(([, init]) => JSON.parse(init.body as string) as Record<string, unknown>);
    expect(hent.mock.calls[0]![0]).toBe("/api/chat");
    expect(kropper[0]).toMatchObject({ sprak: "nb", pageTitle: "Overnatting", pageUrl: `${location.origin}/overnatting/` });
    expect(JSON.stringify(kropper)).not.toContain("ABC123");
    expect(kropper[0]!.sessionId).toMatch(/^p-[\w-]{8,}$/);
    expect(kropper[1]!.sessionId).toBe(kropper[0]!.sessionId);
    await trykk(knapp("Ny samtale"));
    await spor("Hei igjen");
    const siste = JSON.parse(hent.mock.calls.at(-1)![1].body as string) as Record<string, unknown>;
    expect(siste.sessionId).not.toBe(kropper[0]!.sessionId);
  });

  it("shows the site's own words when the route refuses, never the server's", async () => {
    vi.stubGlobal("fetch", async () => new Response('{"error":"SECRET stack"}', { status: 429 }));
    await vis({ kobling: { url: "/api/chat" } });
    await apne();
    await spor("Er det ledig?");
    expect(finn(".cw-bar-error")!.textContent).toContain(PANEL_NORSK.forMange);
    expect(vert.textContent).not.toContain("SECRET");
  });
});

describe("links in an answer", () => {
  it("to the site stay in the tab, others open a new one, and an image is a link", async () => {
    await vis();
    await apne();
    await spor("Hvor?");
    await rute.siste().gi({
      type: "tekst",
      delta: `[a](/kart/) [b](${location.origin}/om/) [c](https://www.example.com/) ![d](https://evil.example/x.png) [e](javascript:alert(1))`,
    });
    const mal = (t: string) => [...vert.querySelectorAll("a")].find((a) => a.textContent === t)!;
    expect([mal("a").target, mal("b").target, mal("c").target]).toEqual(["_top", "_top", "_blank"]);
    expect(mal("c").rel).toContain("noopener");
    expect(vert.querySelector("img")).toBeNull();
    expect(vert.innerHTML).not.toContain("javascript:");
  });
});

describe("what the site is told", () => {
  it("opened, asked, answered and failed, and never what was written", async () => {
    const onHendelse = vi.fn();
    await vis({ onHendelse });
    await apne();
    await spor("Er det ledig?");
    await rute.siste().gi({ type: "ferdig" });
    await spor("Og badstua?");
    await rute.siste().gi({ type: "feil", melding: "Nede" });
    await trykk(knapp("Prøv igjen"));
    await trykk(knapp("Stopp"));
    expect(onHendelse.mock.calls).toEqual([["apnet"], ["spurt"], ["svart"], ["spurt"], ["feilet"], ["spurt"]]);
  });

  it("nothing about answers from the page before", async () => {
    await vis();
    await apne();
    await spor("Er det ledig?");
    const onHendelse = vi.fn();
    await nySide({ onHendelse });
    expect(onHendelse).not.toHaveBeenCalled();
  });
});

describe("on the server", () => {
  it("draws the closed button, and the browser takes over without a difference", async () => {
    sessionStorage.setItem(NOKKEL, JSON.stringify({ v: 1, okt: "p-12345678", apen: true, traad: { id: "t", turer: [] } }));
    smal = true;
    const el = <GjestePanel kobling={rute.send} tekster={TEKSTER} sprak="nb" />;
    vert.replaceChildren();
    vert = document.body.appendChild(document.createElement("div"));
    vert.innerHTML = renderToString(el);
    expect(finn(".cw-panel-knapp")!.textContent).toBe("Spør oss");
    const feil = vi.spyOn(console, "error").mockImplementation(() => {});
    await act(async () => { rot = hydrateRoot(vert, el); });
    expect(feil).not.toHaveBeenCalled();
    // Kept open on the page before, but this is a phone: not even hydration may put a sheet over the page.
    expect(boks()).toBeNull();
  });
});

describe("the languages", () => {
  it("every text the panel draws is the site's own, and the region says its language", async () => {
    const merket = Object.fromEntries(
      Object.keys({ ...PANEL_ENGELSK, knapp: 1, tittel: 1, hilsen: 1, plassholder: 1, bunntekst: 1 }).map((k) => [k, `«${k}»`]),
    ) as PanelTekster;
    await vis({ tekster: merket, sprak: "de", startforslag: ["«f»"] });
    await apne();
    expect(finn(".cw-panel")!.lang).toBe("de");
    const lest = () => [
      ...[...vert.querySelectorAll("[aria-label],[title],[placeholder]")].flatMap((e) => ["aria-label", "title", "placeholder"].map((n) => e.getAttribute(n))),
      ...[...vert.querySelectorAll("*")].flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent)),
    ].filter((t): t is string => !!t?.trim());
    const fremmed = () => lest().filter((t) => !/^«\w+»(: «\w+»)?$/.test(t));
    expect(fremmed()).toEqual([]);
    await spor("«s»");
    expect(fremmed()).toEqual([]);
    await rute.siste().gi({ type: "feil", melding: "«feil»" });
    expect(fremmed()).toEqual([]);
    await spor("«s»");
    await trykk(knapp("«stopp»"));
    expect(fremmed()).toEqual([]);
    await spor("«s»");
    await rute.siste().gi({ type: "tekst", delta: "![](https://x.example/a.png)" });
    expect(vert.textContent).toContain("«bilde»");
    // Scrolled up while the answer comes: the button down to it shows.
    const rull = finn(".cw-bar-thread")!;
    Object.defineProperties(rull, { scrollHeight: { value: 2000 }, clientHeight: { value: 300 } });
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); }); // the jump to the new question has settled
    await act(async () => {
      rull.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true }));
      rull.scrollTop = 100;
      rull.dispatchEvent(new Event("scroll"));
    });
    await rute.siste().gi({ type: "tekst", delta: "\n\n«s»" });
    expect(vert.textContent).toContain("«nyttSvar»");
    expect(fremmed()).toEqual([]);
    await trykk(knapp("«lukk»"));
    await rute.siste().gi({ type: "ferdig" });
    expect(vert.textContent).toContain("«svarKlart»");
    expect(fremmed().filter((t) => t !== ", ")).toEqual([]);
  });

  it("Norwegian and English hold the same texts, none empty and none left in the other language", () => {
    expect(Object.keys(PANEL_ENGELSK).sort()).toEqual(Object.keys(PANEL_NORSK).sort());
    for (const [k, v] of Object.entries(PANEL_ENGELSK)) {
      expect(v.trim()).not.toBe("");
      if (k !== "send") expect(v, k).not.toBe(PANEL_NORSK[k as keyof typeof PANEL_NORSK]);
    }
  });
});
