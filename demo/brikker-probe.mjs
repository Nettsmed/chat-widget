// Browser probe for a long list of context chips, added one at a time with the key, the way an app does it. Run:
// node demo/brikker-probe.mjs [folder for screenshots]. For 1 to 20 chips at bar widths 526, 628, 760 and 1000 it exits 1
// when a chip is narrower than its minimum, a ✕ is outside its chip, a chip lies over the field, or «+N» does not count
// the folded chips. The page carries the reset of a CSS framework (`[hidden]` is `display: none !important`): the chips
// the bar folds are measured under that rule too.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { host: "127.0.0.1" } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const mappe = process.argv[2];
let feil = 0;
const krev = (navn, ok, verdi) => {
  if (!ok) feil += 1;
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn}${ok ? "" : ` ${JSON.stringify(verdi)}`}\n`);
};

/** What the bar looks like to the eye: every chip shown, its ✕, «+N», and the field beside them. */
const mal = () => {
  const r = (el) => el.getBoundingClientRect();
  const slot = document.querySelector(".cw-bar-chip-slot");
  const felt = document.querySelector(".cw-bar-field-slot");
  const synlige = [...document.querySelectorAll("ul.cw-bar-ctx > .cw-bar-ctx-chip")].filter((c) => r(c).width > 0);
  const mer = document.querySelector(".cw-bar-ctx-more");
  const merSynlig = mer && r(mer).width > 0;
  const alle = document.querySelectorAll("ul.cw-bar-ctx > .cw-bar-ctx-chip").length;
  const smaa = synlige.filter((c) => (c.querySelector(".cw-bar-ctx-label")?.getBoundingClientRect().width ?? 99) < 40).length;
  const x = synlige.filter((c) => {
    const k = c.querySelector(".cw-bar-ctx-x");
    if (!k) return false;
    const a = r(k), b = r(c);
    return a.left < b.left - 0.5 || a.right > b.right + 0.5;
  }).length;
  const overFelt = slot && felt ? r(slot).right > r(felt).left + 0.5 : false;
  const brikkeUtenfor = synlige.filter((c) => slot && r(c).right > r(slot).right + 0.5).length;
  const n = merSynlig ? Number(mer.textContent.replace("+", "")) : 0;
  return { alle, synlige: synlige.length, n, smaa, x, overFelt, brikkeUtenfor,
    telling: synlige.length + n === alle };
};

for (const bar of [526, 628, 760, 1000]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript((w) => {
    document.addEventListener("DOMContentLoaded", () => {
      const s = document.createElement("style");
      s.textContent = `[hidden]:where(:not([hidden='until-found'])){display:none!important} .cw-bar{width:${w + 26}px;align-self:center}`;
      document.head.append(s);
    });
  }, bar);
  await page.goto(`${base}?lange=20`, { waitUntil: "networkidle" });
  const mac = await page.evaluate(() => /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform));
  const bredde = await page.evaluate(() => document.querySelector(".cw-bar-composer").clientWidth);
  let verst = null;
  for (let i = 1; i <= 20; i++) {
    await page.locator(".cw-bar-field").focus();
    await page.locator(`[data-rad="TSK-${2000 + i - 1}"]`).hover();
    await page.keyboard.press(`${mac ? "Meta" : "Control"}+e`);
    await page.waitForTimeout(160);
    const m = await page.evaluate(mal);
    const ok = m.alle === i && m.smaa === 0 && m.x === 0 && !m.overFelt && m.brikkeUtenfor === 0 && m.telling;
    if (!ok && !verst) verst = { chips: i, ...m };
    if (i === 8 && mappe) await page.screenshot({ path: `${mappe}/brikker-${bar}-8.png` });
  }
  krev(`composer ${bar}px (measured ${bredde}px): 1 to 20 chips, one at a time`, verst === null, verst);
  await ctx.close();
}

await browser.close();
await server.close();
process.exit(feil ? 1 : 0);
