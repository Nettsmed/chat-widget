// Browser probe for a text of several lines beside a context chip. Run: node demo/linjer-probe.mjs [screenshot folder].
// Exits 1 when the chip does not go to the row under the text, with Send, does not come back, or flips while typing.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const mappe = process.argv[2];
let feil = 0;
const krev = (navn, ok, verdi) => {
  if (!ok) feil += 1;
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn}${ok ? "" : ` ${JSON.stringify(verdi)}`}\n`);
};
const mal = () => {
  const r = (s) => document.querySelector(s).getBoundingClientRect();
  const [b, f, k, s] = [r(".cw-bar-ctx-chip"), r(".cw-bar-field"), r(".cw-bar-composer"), r(".cw-bar-send")];
  const el = document.querySelector(".cw-bar-field");
  return { under: b.top >= f.bottom - 1 && s.top >= f.bottom - 1, sammeRad: b.top < s.bottom && s.top < b.bottom,
    kanter: b.left - k.left < 16 && k.right - s.right < 16, hoyre: k.right - f.right, brikke: b.height, venstre: f.left - k.left, bredde: f.width,
    kuttet: el.scrollHeight > el.clientHeight + 1 && el.clientHeight < 130 };
};
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(`${server.resolvedUrls.local[0]}?chips=1&kort=1`, { waitUntil: "networkidle" });
const felt = page.locator(".cw-bar-field");
await felt.focus();
await page.locator(".cw-bar-ctx-chip").first().waitFor();
await felt.fill("kort");
const en = await page.evaluate(mal);
krev("one line: the chip stands beside the text", !en.under, en);
krev("the chip is 24px", Math.abs(en.brikke - 24) < 1, en);
// Typed a character at a time past the line's end: beside, then under, and never back again.
let forrige = false, bytter = 0;
await felt.fill("");
for (let i = 0; i < 160; i++) {
  await page.keyboard.type(i % 8 === 7 ? " " : "a");
  const { under } = await page.evaluate(mal);
  if (under !== forrige) bytter += 1;
  forrige = under;
}
const flere = await page.evaluate(mal);
krev("typed past the line: under, in one change", flere.under && bytter === 1, { ...flere, bytter });
krev("the text starts at the left edge and is wider", flere.venstre < 16 && flere.bredde > en.bredde + 40, { en, flere });
krev("the text goes to the right edge", flere.hoyre < 16, flere);
krev("the chip to the left and Send to the right, in one row", flere.sammeRad && flere.kanter, flere);
krev("no line is cut", !flere.kuttet, flere);
if (mappe) await page.screenshot({ path: `${mappe}/linjer.png` });
await felt.fill("en\nto");
krev("a line break counts", (await page.evaluate(mal)).under);
await felt.fill("kort");
krev("one line again: beside the text", !(await page.evaluate(mal)).under);
await browser.close();
await server.close();
process.exit(feil ? 1 : 0);
