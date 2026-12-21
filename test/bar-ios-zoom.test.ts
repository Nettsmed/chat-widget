// @vitest-environment jsdom
// iOS zooms the page when a focused text control renders under 16px, and the zoom stays after the keyboard closes.
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

it("renders the bar's text field at 16px, whatever the generic control rules say", () => {
  const css = readFileSync("bar/bar.css", "utf8");
  document.head.innerHTML = `<style>${css}</style>`;
  document.body.innerHTML = '<div class="cw-bar"><textarea class="cw-bar-field"></textarea></div>';
  const felt = document.querySelector("textarea");
  expect(felt && getComputedStyle(felt).fontSize).toBe("16px");
});
