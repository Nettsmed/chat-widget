// @vitest-environment jsdom
// `renderTekst` (0.22.0) and the conversation store (0.23.0) were built side by side. With a store the app's renderer
// still draws every answer, also when a conversation is opened again: the package's markdown never comes back.
import { afterEach, beforeEach, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar, SamtaleLeverandor, lagSamtaleLager, type BarHendelse, type Send } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FARLIG = "Se [lenken](https://ond.example/x) og ![bilde](https://ond.example/p.png)";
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

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const send: Send<null> = async function* (): AsyncGenerator<BarHendelse> {
  yield { type: "tekst", delta: FARLIG };
  yield { type: "ferdig" };
};

it("a store does not bring the package's own markdown back", async () => {
  const lager = lagSamtaleLager();
  act(() => rot.render(
    <SamtaleLeverandor lager={lager}>
      <AiBar tolkKommando={(t) => ({ slag: "ai", tekst: t })} send={send} kontekst={null}
        renderTekst={(tekst) => <p data-egen="">{tekst}</p>} />
    </SamtaleLeverandor>,
  ));
  const forste = lager.les().valgt;
  const kunEgen = () => {
    expect(vert.querySelector("[data-egen]")?.textContent).toBe(FARLIG);
    expect(vert.querySelectorAll(".cw-bar-svar a, .cw-bar-svar img")).toHaveLength(0);
  };
  await act(async () => { lager.apne(forste); lager.sporr(forste, "Hva skjer?", { send, kontekst: null }); });
  await tick();
  kunEgen();
  await act(async () => { lager.velg(lager.ny()); });
  expect(vert.querySelector("[data-egen]")).toBeNull();
  await act(async () => { lager.apne(forste); });
  kunEgen();
});
