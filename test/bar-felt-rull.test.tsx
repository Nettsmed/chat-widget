// @vitest-environment jsdom
// The field's scrollbar: only when the text is taller than the field. jsdom has no layout, so the two heights are given;
// demo/felt-probe.mjs measures the real ones in a browser with classic scrollbars.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AiBar } from "../bar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let rot: Root;
let vert: HTMLDivElement;

beforeEach(() => {
  vert = document.createElement("div");
  document.body.append(vert);
  rot = createRoot(vert);
});

afterEach(() => {
  act(() => rot.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function felt(innhold: number, synlig: number): HTMLTextAreaElement {
  vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockReturnValue(innhold);
  vi.spyOn(HTMLTextAreaElement.prototype, "clientHeight", "get").mockReturnValue(synlig);
  act(() => rot.render(<AiBar tolkKommando={() => ({ slag: "tom" })} send={async function* () {}} kontekst={{}} />));
  return vert.querySelector("textarea")!;
}

it.each([[34, 34], [35, 34]])("one line (%i in %i) has no scrollbar, also when the heights round apart", (inn, ut) => {
  expect(felt(inn, ut).style.overflowY).toBe("hidden");
});

it("text over the highest field scrolls", () => {
  const el = felt(300, 140);
  expect(el.style.height).toBe("140px");
  expect(el.style.overflowY).toBe("auto");
});
