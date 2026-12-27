// Browser probe for the looks an app chooses (docs/bar-contract.md § Looks an app chooses): the demo with `?utseende=1`
// has them all on. Run: node demo/utseende-probe.mjs [folder for screenshots]. Exits 1 when a line fails.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const mappe = process.argv[2];
const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1", port: 0 } });
await server.listen();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
let feil = 0;
const krev = (navn, ok, verdi) => {
  if (!ok) feil += 1;
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn} ${JSON.stringify(verdi)}\n`);
};
const boks = (side, css) => side.locator(css).first().boundingBox();
const midtY = (b) => b.y + b.height / 2;
const stil = (side, css, navn) => side.locator(css).first().evaluate((e, n) => getComputedStyle(e)[n], navn);
const bilde = (side, navn) => (mappe ? side.screenshot({ path: `${mappe}/${navn}.png` }) : undefined);
const apneSide = async (valg, query) => {
  const side = await browser.newPage(valg);
  await side.goto(`${server.resolvedUrls.local[0]}?${query}`, { waitUntil: "networkidle" });
  return side;
};
const treff = (side, css) => side.locator(css).first().evaluate((el) => {
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect();
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  return [[0, 0], [-21, 0], [21, 0], [0, -21], [0, 21]].every(([dx, dy]) => {
    const e = document.elementFromPoint(x + dx, y + dy);
    return e === el || el.contains(e);
  });
});

for (const bredde of [320, 375, 390]) {
  const TELEFON = { viewport: { width: bredde, height: 844 }, hasTouch: true, isMobile: true };
  const s = await apneSide(TELEFON, "utseende=1&mobil=960");
  const [pille, bolge] = [await boks(s, ".cw-bar-pill"), await boks(s, ".demo-bolge")];
  krev(`${bredde}: the pill ends where the app's control begins`, pille.x + pille.width <= bolge.x + 0.5, { pille, bolge });
  await bilde(s, `pille-${bredde}`);
  await s.locator(".cw-bar-pill").tap();
  await s.waitForTimeout(500);
  const [start, felt, verktoy] = [await boks(s, ".demo-pluss"), await boks(s, ".cw-bar-field"), await boks(s, ".demo-mic")];
  krev(`${bredde}: «+», the field and the mic on one line in that order`,
    start.x + start.width <= felt.x + 0.5 && felt.x + felt.width <= verktoy.x + 0.5
    && Math.abs(midtY(start) - midtY(felt)) < 2 && Math.abs(midtY(verktoy) - midtY(felt)) < 2, { start, felt, verktoy });
  krev(`${bredde}: tools are 44px`, [start, verktoy].every((b) => b.width >= 44 && b.height >= 44), { start, verktoy });
  krev(`${bredde}: no Send while empty`, !(await s.locator(".cw-bar-send").isVisible()), {});
  krev(`${bredde}: the app's corner`, (await stil(s, ".cw-bar-composer", "borderTopLeftRadius")) === "28px", {});
  krev(`${bredde}: the empty sheet is the app's`, await s.locator(".demo-hilsen").isVisible(), {});
  const [komponist, ark] = [await boks(s, ".cw-bar-composer"), await boks(s, ".cw-bar-sheet")];
  const luft = ark.y + ark.height - (komponist.y + komponist.height);
  krev(`${bredde}: arkBunn under the field`, luft >= 24, luft);
  await bilde(s, `ark-${bredde}`);
  await s.locator(".cw-bar-field").fill("hei");
  const send = await boks(s, ".cw-bar-send");
  krev(`${bredde}: Send is 44px, last and on the line`, send.width === 44 && send.height === 44
    && send.x >= verktoy.x && Math.abs(midtY(send) - midtY(await boks(s, ".cw-bar-field"))) < 2, send);
  krev(`${bredde}: nothing wider than the phone`, await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), {});

  await s.locator(".demo-mic").tap();
  const [ord, rad] = [await boks(s, ".cw-bar-over"), await boks(s, ".demo-opptak")];
  krev(`${bredde}: while recording the controls have a row under the words`, rad.y >= ord.y + ord.height - 1
    && rad.width > komponist.width * 0.8, { ord, rad });
  krev(`${bredde}: the field's own text is not drawn under them`,
    (await stil(s, ".cw-bar-field", "color")) === "rgba(0, 0, 0, 0)", {});
  krev(`${bredde}: Send, «+» and the mic are away`, !(await s.locator(".cw-bar-send, .demo-pluss, .demo-mic")
    .evaluateAll((l) => l.some((e) => e.checkVisibility()))), {});
  await bilde(s, `opptak-${bredde}`);
  await s.locator(".demo-opptak button").tap();

  await s.locator(".cw-bar-field").fill("vis forslag");
  await s.locator(".cw-bar-send").tap();
  await s.locator(".demo-liten").first().waitFor({ timeout: 20_000 });
  await s.waitForTimeout(400);
  krev(`${bredde}: a small button of the app's has a 44px hit area`, await treff(s, ".demo-liten"), {});
  await s.close();
}

const d = await apneSide({ viewport: { width: 1280, height: 900 } }, "utseende=1");
krev("computer: no Send while empty", !(await d.locator(".cw-bar-send").isVisible()), {});
krev("computer: the package's own corner", (await stil(d, ".cw-bar-composer", "borderTopLeftRadius")) !== "28px", {});
await d.locator(".cw-bar-field").fill("hei");
krev("computer: Send comes with the text", await d.locator(".cw-bar-send").isVisible(), {});
await d.locator(".demo-mic").click();
const [ordD, radD] = [await boks(d, ".cw-bar-over"), await boks(d, ".demo-opptak")];
krev("computer: the recording's row is under the words", radD.y >= ordD.y + ordD.height - 1, { ordD, radD });
await bilde(d, "opptak-1280");
await d.close();

// Without the options: the look before 0.32.0.
const f = await apneSide({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, "mobil=960");
await f.locator(".cw-bar-pill").tap();
await f.waitForTimeout(500);
const vanlig = await boks(f, ".cw-bar-send");
krev("without the options: Send shows, 38px", vanlig?.width === 38 && vanlig?.height === 38, vanlig);
krev("without the options: a line over the field", (await stil(f, ".cw-bar-sheet-foot", "borderTopWidth")) === "1px", {});

await browser.close();
await server.close();
process.stdout.write(feil ? `${feil} failures\n` : "all ok\n");
process.exit(feil ? 1 : 0);
