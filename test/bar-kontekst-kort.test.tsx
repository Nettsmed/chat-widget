// @vitest-environment jsdom
// The short text of a context chip (`kort`): shown instead of the name, which stays for the title and a screen reader.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, type KontekstElement, type Send, type TolkKommando } from "../bar";
import { egenRad, kopierKontekst } from "../bar/kontekst";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A: KontekstElement = { id: "a", label: "TSK-1 Bytt kontrollpanel", kort: "TSK-1" };
const B: KontekstElement = { id: "b", label: "TSK-2 Lag tavle", kort: "TSK-2" };
const LANG: KontekstElement = { id: "c", label: "Et prosjekt" };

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
});

const tolk: TolkKommando<null> = (tekst) => (tekst.trim() ? { slag: "ai", tekst } : { slag: "tom" });
const sendSpy = vi.fn<Send<null>>(async function* () {
  yield { type: "tekst", delta: "Hei" };
  yield { type: "ferdig", id: "s1" };
});
const tegn = (liste: readonly KontekstElement[]) => act(() => rot.render(
  <AiBar tolkKommando={tolk} send={sendSpy} kontekst={null} kontekstListe={liste} onFjernKontekst={() => undefined} />,
));
const brikke = () => vert.querySelector<HTMLElement>(".cw-bar-ctx-chip")!;
const plass = () => vert.querySelector<HTMLElement>(".cw-bar-chip-slot")!;

describe("kort on a context chip", () => {
  it("is what the chip shows, with the whole name as title, on the ✕ and for a screen reader", () => {
    tegn([A]);
    const synlig = brikke().querySelector(".cw-bar-ctx-label")!;
    expect(synlig.textContent).toBe("TSK-1");
    expect(synlig.getAttribute("aria-hidden")).toBe("true");
    expect(brikke().querySelector(".cw-bar-sr")?.textContent).toBe("TSK-1 Bytt kontrollpanel");
    expect(brikke().title).toBe("TSK-1 Bytt kontrollpanel");
    expect(brikke().querySelector("button")?.getAttribute("aria-label")).toBe("Fjern TSK-1 Bytt kontrollpanel");
  });

  it("changes nothing for a chip without it", () => {
    tegn([LANG, { ...LANG, id: "d" }]);
    expect(brikke().querySelector(".cw-bar-ctx-label")?.textContent).toBe("Et prosjekt");
    expect(brikke().querySelector(".cw-bar-sr")).toBeNull();
    expect(plass().hasAttribute("data-egen-rad")).toBe(false);
  });

  it("moves the chip to a row of its own while the text has several lines", () => {
    tegn([A]);
    const felt = vert.querySelector<HTMLTextAreaElement>(".cw-bar-field")!;
    const skriv = (tekst: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(felt, tekst);
      felt.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const flere = () => vert.querySelector(".cw-bar-composer")!.hasAttribute("data-flere-linjer");
    expect(flere()).toBe(false);
    skriv("en\nto");
    expect(flere()).toBe(true);
    skriv("en");
    expect(flere()).toBe(false);
  });

  it("gives two or more chips a row of their own, and one chip the field's row", () => {
    tegn([A]);
    expect(plass().hasAttribute("data-egen-rad")).toBe(false);
    tegn([A, B]);
    expect(plass().getAttribute("data-egen-rad")).toBe("true");
    expect(egenRad([A, LANG])).toBe(true);
    expect(egenRad([])).toBe(false);
  });

  it("goes with the question and stands above it in the thread", async () => {
    tegn([A]);
    const felt = vert.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(felt, "hva nå?");
      felt.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { felt.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(sendSpy.mock.calls[0]?.[0].kontekstListe).toEqual([A]);
    const sendt = vert.querySelector<HTMLElement>(".cw-bar-sent-chip")!;
    expect(sendt.title).toBe(A.label);
    expect(sendt.querySelector("[aria-hidden]")?.textContent).toBe("TSK-1");
  });

  it("is copied only when it is there", () => {
    expect(kopierKontekst([A, LANG])).toEqual([A, LANG]);
    expect(Object.keys(kopierKontekst([LANG])[0]!)).toEqual(["id", "label"]);
  });
});
