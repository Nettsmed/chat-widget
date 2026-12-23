// @vitest-environment jsdom
// Earlier conversations: the groups, the search, and what the bar does with the app's list.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiBar, type AiBarProps, type BarHendelse, type BarTraad, type HistorikkKilde, type HistorikkRad, type Send,
  type TolkKommando,
} from "../bar";
import { grupper, sokRader, tidTekst } from "../klosser/historikk/gruppering";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const naa = new Date(2026, 11, 23, 9, 0).getTime();
const den = (dag: number, time = 12) => new Date(2026, 11, dag, time).getTime();
const rad = (id: string, sist: number, tittel = `Samtale ${id}`): HistorikkRad => ({ id, tittel, sist });

describe("groups", () => {
  it("by the reader's calendar, newest first, and no empty group", () => {
    const g = grupper([rad("a", den(23, 0)), rad("b", den(22, 23)), rad("c", den(17, 0)), rad("d", den(16, 23)), rad("e", den(23, 8))], naa);
    expect(g.map((x) => [x.navn, x.rader.map((r) => r.id)])).toEqual([
      ["iDag", ["e", "a"]], ["iGaar", ["b"]], ["sisteUke", ["c"]], ["eldre", ["d"]],
    ]);
    expect(grupper([rad("d", den(1))], naa).map((x) => x.navn)).toEqual(["eldre"]);
    expect(grupper([], naa)).toEqual([]);
  });

  it("yesterday is yesterday also when the clock was moved in the night", () => {
    // Europe/Oslo: 25 October 2026 has 25 hours, 28 March 2027 has 23.
    for (const [dag, forrige] of [[new Date(2026, 9, 26, 0, 10), new Date(2026, 9, 25, 0, 5)], [new Date(2027, 2, 29, 23, 50), new Date(2027, 2, 28, 0, 5)]] as const) {
      expect(grupper([rad("x", forrige.getTime())], dag.getTime())[0]!.navn).toBe("iGaar");
    }
  });

  it("the time reads shorter the closer it is", () => {
    expect(tidTekst(den(23, 8), naa, "nb-NO")).toBe("08:00");
    expect(tidTekst(den(20), naa, "nb-NO")).toBe("søndag");
    expect(tidTekst(den(2), naa, "nb-NO")).toBe("2. des.");
    expect(tidTekst(new Date(2025, 4, 3).getTime(), naa, "nb-NO")).toBe("3. mai 2025");
  });
});

describe("search", () => {
  const rader = [{ ...rad("a", 1, "Hvor mange lag har levert?"), sokbar: "og bare i Agder" }, rad("b", 2, "Frifond i Agder")];
  it("reads every question, not only the title, in any order and any case", () => {
    expect(sokRader(rader, "AGDER lag").map((r) => r.id)).toEqual(["a"]);
    expect(sokRader(rader, "agder").map((r) => r.id)).toEqual(["a", "b"]);
    expect(sokRader(rader, "  ")).toEqual(rader);
    expect(sokRader(rader, "oslo")).toEqual([]);
  });
});

let rot: Root;
let vert: HTMLDivElement;
let mobil = false;
let bred = false;
const tolk: TolkKommando<null> = (t) => (t.trim() ? { slag: "ai", tekst: t.trim() } : { slag: "tom" });
const svar: Send<null> = async function* (): AsyncGenerator<BarHendelse> { yield { type: "tekst", delta: "Hei" }; yield { type: "ferdig" }; };
const SAMTALE: BarTraad = { id: "a", turer: [{ id: "1", sporsmal: "Hei?", statuser: [], tekst: "Ja.", data: [], tilstand: "ferdig" }] };

const lagKilde = () => ({
  hent: vi.fn(async (): Promise<readonly HistorikkRad[]> => [rad("a", Date.now(), "Den første"), rad("b", Date.now() - 1, "Den andre")]),
  apne: vi.fn(async (_id: string) => {}), ny: vi.fn(), slett: vi.fn(async (_id: string) => {}),
});
const vis = async (historikk: HistorikkKilde | undefined, o: Partial<AiBarProps<null>> = {}) => act(async () => {
  rot.render(<AiBar tolkKommando={tolk} send={svar} kontekst={null} traad={SAMTALE} onTraadEndret={() => {}}
    {...(historikk ? { historikk } : {})} {...o} />);
});
const knapp = (navn: string) => [...vert.querySelectorAll<HTMLElement>("button")]
  .find((b) => (b.getAttribute("aria-label") ?? b.textContent)?.trim() === navn);
const rader = () => [...vert.querySelectorAll<HTMLElement>(".cw-hist-rad")];
const trykk = async (el: HTMLElement | undefined) => act(async () => { el!.focus(); el!.click(); });
const apneLista = () => trykk(knapp("Tidligere samtaler"));

beforeEach(() => {
  mobil = false;
  bred = false;
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("max-width") ? mobil : media.includes("min-width") ? bred : false, media,
    addEventListener: () => {}, removeEventListener: () => {},
  }));
  vert = document.body.appendChild(document.createElement("div"));
  rot = createRoot(vert);
});
afterEach(() => {
  act(() => rot.unmount());
  vert.remove();
  vi.unstubAllGlobals();
});

describe("the list in the bar", () => {
  it("is not there without a source, and is not read before it is opened", async () => {
    await vis(undefined);
    expect(knapp("Tidligere samtaler")).toBeUndefined();
    const kilde = lagKilde();
    await vis(kilde);
    expect(kilde.hent).not.toHaveBeenCalled();
    await apneLista();
    expect(kilde.hent).toHaveBeenCalledTimes(1);
    expect(rader().map((r) => r.querySelector(".cw-hist-tittel")!.textContent)).toEqual(["Den første", "Den andre"]);
    expect(rader()[0]!.getAttribute("aria-current")).toBe("true");
  });

  it("closes when a conversation is opened, and stays with a word when it cannot be", async () => {
    const kilde = lagKilde();
    await vis(kilde);
    await apneLista();
    kilde.apne.mockRejectedValueOnce(new Error("hemmelig"));
    await trykk(rader()[1]);
    expect(vert.querySelector(".cw-hist")!.textContent).toContain("Fikk ikke åpnet samtalen. Prøv igjen.");
    expect(vert.textContent).not.toContain("hemmelig");
    await trykk(rader()[1]);
    expect(kilde.apne).toHaveBeenLastCalledWith("b");
    expect(vert.querySelector(".cw-hist")).toBeNull();
    expect(document.activeElement).toBe(vert.querySelector("textarea"));
  });

  it("Esc closes the list and leaves the thread, for the app too", async () => {
    const appen = vi.fn();
    document.addEventListener("keydown", appen);
    await vis(lagKilde());
    await apneLista();
    await act(async () => { vert.querySelector(".cw-hist")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(vert.querySelector(".cw-hist")).toBeNull();
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
    expect(document.activeElement).toBe(knapp("Tidligere samtaler"));
    expect(appen).not.toHaveBeenCalled();
    document.removeEventListener("keydown", appen);
  });

  it("nothing is deleted before the question is answered, and a refusal keeps the row", async () => {
    const kilde = lagKilde();
    await vis(kilde);
    await apneLista();
    await trykk(knapp("Slett «Den andre»"));
    expect(kilde.slett).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(knapp("Avbryt"));
    await trykk(knapp("Avbryt"));
    expect(rader()).toHaveLength(2);
    kilde.slett.mockRejectedValueOnce(new Error("nei"));
    await trykk(knapp("Slett «Den andre»"));
    await trykk(knapp("Slett"));
    expect(rader()).toHaveLength(2);
    expect(vert.querySelector('[role="alert"]')!.textContent).toContain("Fikk ikke slettet samtalen.");
    await trykk(knapp("Slett «Den andre»"));
    await trykk(knapp("Slett"));
    expect(kilde.slett).toHaveBeenLastCalledWith("b");
    expect(rader()).toHaveLength(1);
  });

  it("an app that cannot delete gets no button for it", async () => {
    const { slett: _, ...uten } = lagKilde();
    await vis(uten);
    await apneLista();
    expect(rader()).toHaveLength(2);
    expect(vert.querySelector(".cw-hist-slett")).toBeNull();
  });

  it("«Ny samtale» asks the app for one", async () => {
    const kilde = lagKilde();
    await vis(kilde);
    await trykk(knapp("Ny samtale"));
    expect(kilde.ny).toHaveBeenCalledTimes(1);
  });

  it("a list that cannot be read says so, and can be asked for again", async () => {
    const kilde = lagKilde();
    kilde.hent.mockRejectedValueOnce(new Error("503"));
    await vis(kilde);
    await apneLista();
    expect(vert.querySelector('[role="alert"]')!.textContent).toContain("Fikk ikke hentet samtalene.");
    await trykk([...vert.querySelectorAll<HTMLElement>(".cw-hist button")].find((b) => b.textContent === "Prøv igjen"));
    expect(rader()).toHaveLength(2);
  });
});

describe("the list elsewhere", () => {
  it("beside the conversation on a wide page, read again when a question is answered", async () => {
    bred = true;
    const kilde = lagKilde();
    await vis(kilde, { visning: "side" });
    expect(vert.querySelector("aside.cw-hist-fast .cw-hist")).not.toBeNull();
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
    expect(knapp("Tidligere samtaler")).toBeUndefined();
    const lest = kilde.hent.mock.calls.length;
    await vis(kilde, { visning: "side", traad: { ...SAMTALE, turer: [...SAMTALE.turer, { ...SAMTALE.turer[0]!, id: "2" }] } });
    expect(kilde.hent.mock.calls.length).toBe(lest + 1);
  });

  it("in place of the conversation on a narrow page, and gone when a question is asked", async () => {
    await vis(lagKilde(), { visning: "side" });
    await apneLista();
    expect(vert.querySelector(".cw-hist-flate")).not.toBeNull();
    expect(vert.querySelector(".cw-bar-thread")).toBeNull();
    await vis(lagKilde(), { visning: "side", traad: { ...SAMTALE, turer: [...SAMTALE.turer, { ...SAMTALE.turer[0]!, id: "2" }] } });
    expect(vert.querySelector(".cw-hist-flate")).toBeNull();
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
  });

  it("in the phone's sheet, with its buttons in the head, and closed with it", async () => {
    mobil = true;
    await vis(lagKilde());
    await trykk(vert.querySelector<HTMLElement>(".cw-bar-pill")!);
    expect(vert.querySelector(".cw-bar-sheet-head")!.contains(knapp("Tidligere samtaler")!)).toBe(true);
    await apneLista();
    expect(vert.querySelector(".cw-bar-sheet-body .cw-hist")).not.toBeNull();
    await trykk(knapp("Lukk"));
    await trykk(vert.querySelector<HTMLElement>(".cw-bar-pill")!);
    expect(vert.querySelector(".cw-hist")).toBeNull();
  });

  it("a page has nothing that closes it, and shows the app's own words when it is empty", async () => {
    await vis(undefined, { visning: "side", traad: { turer: [] }, tom: <p>Hva lurer du på?</p> });
    expect(vert.textContent).toContain("Hva lurer du på?");
    await vis(undefined, { visning: "side", tom: <p>Hva lurer du på?</p> });
    expect(vert.textContent).not.toContain("Hva lurer du på?");
    expect(vert.querySelector(".cw-bar-thread-topp")).toBeNull();
    await act(async () => { vert.querySelector("textarea")!.focus(); vert.querySelector("textarea")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(vert.querySelector(".cw-bar-thread")).not.toBeNull();
  });
});
