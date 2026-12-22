// @vitest-environment jsdom
// `renderTekst`: the app draws the answer's text. The package's own markdown must then never draw any of it, since
// there a model's link to any host can be clicked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  AiBar, type AiBarProps, type BarHendelse, type BarTraad, type BarTurTilstand, type RenderTekst, type Send,
  type TolkKommando,
} from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FARLIG = "Se [lenken](https://ond.example/x), https://ond.example/bar og ![bilde](https://ond.example/p.png)";

let rot: Root;
let vert: HTMLDivElement;

beforeEach(() => {
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});

afterEach(() => {
  act(() => rot.unmount());
  vert.remove();
  vi.unstubAllGlobals();
});

const tolk: TolkKommando<null> = (tekst) => (tekst.trim() ? { slag: "ai", tekst: tekst.trim() } : { slag: "tom" });

/** A stream the test feeds one event at a time. Ends quietly when the bar aborts. */
function styrt() {
  const ko: BarHendelse[] = [];
  let vekk = () => {};
  const send: Send<null> = async function* (_melding, _kontekst, signal) {
    signal.addEventListener("abort", () => vekk());
    while (!signal.aborted) {
      const neste = ko.shift();
      if (neste) yield neste;
      else await new Promise<void>((ferdig) => { vekk = ferdig; });
    }
  };
  const gi = (h: BarHendelse) => act(async () => {
    ko.push(h);
    vekk();
    await new Promise((r) => setTimeout(r, 0));
  });
  return { send, gi };
}

const tegn = (ekstra: Partial<AiBarProps<null>>) => {
  const { send } = styrt();
  act(() => rot.render(<AiBar tolkKommando={tolk} send={send} kontekst={null} {...ekstra} />));
};

const felt = () => vert.querySelector("textarea")!;
const svar = () => vert.querySelector(".cw-bar-svar");
const egen = () => vert.querySelector("[data-egen]");

async function sporr(tekst: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(felt(), tekst);
    felt().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    felt().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}

const lagRender = () => vi.fn<RenderTekst>((tekst): ReactNode => <p data-egen="">{tekst}</p>);

/** All of the text is the app's, and nothing in the answer came from the package's markdown. */
function kunEgen(tekst: string) {
  expect(egen()?.textContent).toBe(tekst);
  expect(vert.querySelectorAll("[data-egen]")).toHaveLength(1);
  expect(svar()!.querySelectorAll("a, img, strong, table")).toHaveLength(0);
}

const lagret = (tilstand: BarTurTilstand, tekst = FARLIG): BarTraad => ({
  turer: [{ id: "t1", sporsmal: "Hva skjer?", tekst, statuser: [], data: [], tilstand, ...(tilstand === "feil" ? { feil: "Brøt sammen" } : {}) }],
});

function mobil() {
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: true, media, addEventListener: () => {}, removeEventListener: () => {},
  }));
}

describe("AiBar: renderTekst", () => {
  it("draws the text while it streams and when it is finished, with the turn, and keeps the caret", async () => {
    const { send, gi } = styrt();
    const renderTekst = lagRender();
    tegn({ send, renderTekst });
    await sporr("Hva skjer?");
    expect(renderTekst).not.toHaveBeenCalled();

    await gi({ type: "tekst", delta: FARLIG });
    kunEgen(FARLIG);
    expect(renderTekst.mock.lastCall?.[1].tur).toMatchObject({ sporsmal: "Hva skjer?", tilstand: "strommer" });
    expect(svar()!.querySelector(".cw-bar-caret")).not.toBeNull();

    await gi({ type: "tekst", delta: " **mer**" });
    kunEgen(`${FARLIG} **mer**`);

    await gi({ type: "ferdig" });
    kunEgen(`${FARLIG} **mer**`);
    expect(renderTekst.mock.lastCall?.[1].tur.tilstand).toBe("ferdig");
    expect(svar()!.querySelector(".cw-bar-caret")).toBeNull();
  });

  it("draws the text of an answer that was stopped, beside «Stoppet»", async () => {
    const { send, gi } = styrt();
    tegn({ send, renderTekst: lagRender() });
    await sporr("Hva skjer?");
    await gi({ type: "tekst", delta: FARLIG });
    await act(async () => { vert.querySelector<HTMLButtonElement>('button[aria-label="Stopp"]')!.click(); });
    kunEgen(FARLIG);
    expect(vert.querySelector(".cw-bar-stopped")?.textContent).toBe("Stoppet");
  });

  it("draws the text of an answer that failed, beside the error line and the data parts", async () => {
    const { send, gi } = styrt();
    tegn({ send, renderTekst: lagRender(), renderData: (del) => <i>{del.navn}</i> });
    await sporr("Hva skjer?");
    await gi({ type: "tekst", delta: FARLIG });
    await gi({ type: "data", navn: "kort", verdi: 1 });
    await gi({ type: "feil", melding: "Brøt sammen" });
    kunEgen(FARLIG);
    expect(vert.querySelector(".cw-bar-error")?.textContent).toContain("Brøt sammen");
    expect(vert.querySelector(".cw-bar-data")?.textContent).toBe("kort");
  });

  it.each<BarTurTilstand>(["ferdig", "stoppet", "feil"])("draws a stored answer: %s", (tilstand) => {
    tegn({ traad: lagret(tilstand), onTraadEndret: () => {}, renderTekst: lagRender() });
    act(() => { felt().focus(); document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true, bubbles: true })); });
    kunEgen(FARLIG);
  });

  it("draws the text in the mobile sheet too", () => {
    mobil();
    tegn({ traad: lagret("ferdig"), onTraadEndret: () => {}, renderTekst: lagRender() });
    act(() => { vert.querySelector<HTMLButtonElement>(".cw-bar-pill")!.click(); });
    expect(vert.querySelector('[role="dialog"]')).not.toBeNull();
    kunEgen(FARLIG);
  });

  it.each([null, undefined, ""])("never falls back to the package's markdown when the app draws %j", (tomt) => {
    tegn({ traad: lagret("ferdig"), onTraadEndret: () => {}, renderTekst: () => tomt });
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true, bubbles: true })); });
    expect(svar()).not.toBeNull();
    expect(svar()!.innerHTML).toBe("");
  });

  it("without the prop the package draws the markdown as before", () => {
    tegn({ traad: lagret("ferdig", "**Hei** [lenke](https://a.example/x)"), onTraadEndret: () => {} });
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true, bubbles: true })); });
    expect(svar()!.querySelector("strong")?.textContent).toBe("Hei");
    const a = svar()!.querySelector("a")!;
    expect([a.getAttribute("href"), a.target, a.rel]).toEqual(["https://a.example/x", "_blank", "noopener noreferrer"]);
  });
});
