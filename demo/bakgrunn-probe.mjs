// Browser probe for background conversations (docs/bar-contract.md § Background conversations). Run:
// node demo/bakgrunn-probe.mjs [folder for screenshots]. Exits 1 when a pill or the capsule is outside the screen, the
// page scrolls sideways, a touch target is under 44px, the status pills are not three (and «+N»), or the toast, the
// focus ring, the live region or the reduced motion is wrong.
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
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${navn} ${JSON.stringify(verdi)}\n`);
};

/** [width, height, touch]. 844x390 is a phone on its side: wider than the sheet's limit, still a touch screen. */
const STORRELSER = [[320, 568, true], [390, 844, true], [768, 1024, true], [844, 390, true], [1280, 800, false],
  [1920, 1080, false]];

const sjekk = () => {
  const boks = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, r.height]; };
  const inne = (b) => b[0] >= -0.5 && b[1] >= -0.5 && b[2] <= innerWidth + 0.5 && b[3] <= innerHeight + 0.5;
  const piller = [...document.querySelectorAll(".cw-bar-statuspill")];
  const flere = document.querySelector(".cw-bar-statuspill-flere");
  const kapsel = document.querySelector(".cw-bar-capsule");
  const mal = [...piller, ...(flere ? [flere] : []), ...(kapsel ? [kapsel] : [])];
  return {
    piller: piller.length, flere: flere?.textContent ?? null, kapsel: kapsel?.textContent ?? null,
    utenfor: mal.filter((el) => !inne(boks(el))).length,
    laveste: mal.length ? Math.round(Math.min(...mal.map((el) => boks(el)[4]))) : null,
    sidelengs: document.documentElement.scrollWidth > innerWidth,
  };
};

for (const [width, height, touch] of STORRELSER) {
  for (const n of [1, 3, 5]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    await page.goto(`${base}?jobber=${n}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const r = await page.evaluate(sjekk);
    const mobil = r.kapsel !== null;
    const venter = mobil ? n > 1 ? `${n} jobber` : "Jobber" : null;
    const ok = !r.sidelengs && r.utenfor === 0
      && (mobil ? r.kapsel.startsWith(venter) : r.piller === Math.min(n, 3) && r.flere === (n > 3 ? `+${n - 3}` : null))
      && (!touch || r.laveste === null || r.laveste >= (mobil ? 40 : 44));
    krev(`${width}x${height} ${n} jobber`, ok, r);
    if (mappe) await page.screenshot({ path: `${mappe}/bakgrunn-${width}x${height}-${n}.png` });
    await page.close();
  }
}

// Desktop: «+N» opens the rest, a press opens that conversation, hide leaves it running.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}?jobber=5`, { waitUntil: "networkidle" });
  await page.locator(".cw-bar-statuspill-flere").click();
  krev("«+N» shows all five", (await page.locator(".cw-bar-statuspill").count()) === 5, null);
  const siste = page.locator(".cw-bar-statuspill").nth(4);
  const pillTittel = await siste.getAttribute("title");
  await siste.click();
  const tittel = await page.locator(".cw-bar-thread").textContent();
  krev("a pill opens its conversation", tittel.includes(pillTittel), { pillTittel, tittel });
  krev("it is not a pill while on screen", (await page.locator(".cw-bar-statuspill").count()) === 4, null);
  await page.getByRole("button", { name: "Skjul, la den jobbe" }).click();
  krev("hide leaves it running, as a pill", (await page.locator(".cw-bar-statuspill").count()) === 5, null);
  // Keyboard: the ring is visible on a pill.
  await page.locator(".cw-bar-statuspill").first().focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  krev("focus ring on a pill", ring === "solid", ring);
  await page.close();
}

// A real answer that ends off screen: toast for 6 seconds, in a region that was there before.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}?jobber=1&scenario=treg`, { waitUntil: "networkidle" });
  const fantes = await page.evaluate(() => document.querySelector(".cw-bar-varsel")?.getAttribute("role"));
  krev("the toast's region is there before its text", fantes === "status", fantes);
  await page.locator(".cw-bar-field").fill("Hva er neste steg?");
  await page.keyboard.press("Enter");
  await page.evaluate(() => window.demoLager.ny());
  await page.locator(".cw-bar-varsel-boks").waitFor({ timeout: 8000 });
  const tekst = await page.locator(".cw-bar-varsel").textContent();
  krev("toast text", /^Ferdig: Hva er neste steg\?Åpne$/.test(tekst), tekst);
  await page.waitForTimeout(6400);
  krev("toast gone after 6 s", (await page.locator(".cw-bar-varsel-boks").count()) === 0, null);
  krev("the finished one stays as a pill with ✓",
    (await page.locator(".cw-bar-statuspill-ok").count()) === 1, null);
  await page.close();
}

// The toast in an open phone sheet covers neither the field, Send, the chips, «Skjul, la den jobbe» nor the sheet's header.
for (const [width, height] of [[390, 844], [320, 568]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${base}?jobber=2`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.demoLager.apne("jobb-0"));
  await page.evaluate(() => {
    const s = window.demoLager.les().samtaler.find((x) => x.id === "jobb-1");
    const t = s.traad.turer[0];
    window.demoLager.leggInn([{ id: "jobb-1", start: s.start, traad: { id: "jobb-1", turer: [{ ...t, tilstand: "ferdig", tekst: "Svar" }] } }]);
  });
  await page.locator(".cw-bar-varsel-boks").waitFor();
  await page.waitForTimeout(600); // the sheet has settled
  const r = await page.evaluate(() => {
    const boks = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const rammer = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const toast = boks(document.querySelector(".cw-bar-varsel-boks"));
    const mal = [".cw-bar-composer", ".cw-bar-bg", ".cw-bar-sheet-head"].flatMap((v) =>
      [...document.querySelectorAll(v)].map((el) => [v, boks(el)]));
    return { toast, dekker: mal.filter(([, b]) => rammer(toast, b)).map(([v]) => v), inne: toast[1] >= 0 && toast[3] <= innerHeight };
  });
  krev(`${width}x${height} the toast covers nothing in the open sheet`, r.dekker.length === 0 && r.inne, r);
  if (mappe) await page.screenshot({ path: `${mappe}/bakgrunn-toast-ark-${width}x${height}.png` });
  await ctx.close();
}

// The thread starts below the toast while it is up: the first question of a short thread is not under it, and a
// thread the user has scrolled does not move when the toast comes or goes.
for (const [width, height] of [[390, 844], [320, 568]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${base}?jobber=2`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.demoLager.apne("jobb-0"));
  await page.waitForTimeout(600);
  const ende = () => page.evaluate(() => {
    const s = window.demoLager.les().samtaler.find((x) => x.id === "jobb-1");
    window.demoLager.leggInn([{ id: "jobb-1", start: s.start, traad: { id: "jobb-1", turer: [{ ...s.traad.turer[0], tilstand: "ferdig", tekst: "Svar" }] } }]);
  });
  const maal = () => page.evaluate(() => {
    const r = (el) => el.getBoundingClientRect();
    const boks = document.querySelector(".cw-bar-varsel-boks");
    const forste = document.querySelector(".cw-bar-thread .cw-bar-message[data-rolle='bruker']");
    return { toppen: boks ? r(boks).bottom : null, spm: r(forste).top };
  });
  await ende();
  await page.locator(".cw-bar-varsel-boks").waitFor();
  await page.waitForTimeout(300);
  const m = await maal();
  krev(`${width}x${height} the first question of a short thread is below the toast`, m.spm >= m.toppen, m);
  await page.waitForTimeout(6300);
  // A long thread, scrolled a little from the bottom: nothing moves when the toast comes.
  await page.evaluate(() => {
    const s = window.demoLager.les().samtaler.find((x) => x.id === "jobb-0");
    const t = s.traad.turer[0];
    const turer = Array.from({ length: 14 }, (_, i) => ({ ...t, id: `l-${i}`, sporsmal: `Spørsmål ${i}`, tilstand: "ferdig", tekst: `Svar ${i}` }));
    window.demoLager.leggInn([{ id: "jobb-0", start: s.start, traad: { id: "jobb-0", turer } }]);
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const t = document.querySelector(".cw-bar-thread"); t.scrollTop = t.scrollTop - 120; });
  await page.waitForTimeout(300);
  const foer = await page.evaluate(() => document.querySelector(".cw-bar-turn:nth-child(10)").getBoundingClientRect().top);
  await page.evaluate(() => {
    const s = window.demoLager.les().samtaler.find((x) => x.id === "jobb-1");
    window.demoLager.leggInn([{ id: "jobb-1", start: s.start + 1, traad: { id: "jobb-1", turer: [{ ...s.traad.turer[0], id: "n", tilstand: "ferdig", tekst: "Nytt" }] } }]);
  });
  await page.locator(".cw-bar-varsel-boks").waitFor().catch(() => {});
  await page.waitForTimeout(300);
  const med = await page.evaluate(() => document.querySelector(".cw-bar-turn:nth-child(10)").getBoundingClientRect().top);
  krev(`${width}x${height} a scrolled thread does not move when the toast comes`, Math.abs(med - foer) <= 1, { foer, med });
  await page.waitForTimeout(6300);
  const etter = await page.evaluate(() => document.querySelector(".cw-bar-turn:nth-child(10)").getBoundingClientRect().top);
  krev(`${width}x${height} nor when it goes`, Math.abs(etter - foer) <= 1, { foer, etter });
  await ctx.close();
}

// Desktop: the toast covers nothing the user acts on: not the open thread (a proposal last in it with its card), not
// the field, not the pills.
for (const [width, height] of [[1280, 800], [1920, 1080]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await page.goto(`${base}?jobber=2`, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    const s = window.demoLager.les().samtaler.find((x) => x.id === "jobb-0");
    const t = s.traad.turer[0];
    window.demoLager.leggInn([{ id: "jobb-0", start: s.start, traad: { id: "jobb-0", turer: [{ ...t, tilstand: "ferdig",
      tekst: "Her er forslaget.", data: [{ navn: "oppgaver", verdi: ["TSK-1", "TSK-2"] }] }] } }]);
    window.demoLager.apne("jobb-0");
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const s = window.demoLager.les().samtaler.find((x) => x.id === "jobb-1");
    window.demoLager.leggInn([{ id: "jobb-1", start: s.start, traad: { id: "jobb-1", turer: [{ ...s.traad.turer[0], tilstand: "ferdig", tekst: "Svar" }] } }]);
  });
  await page.locator(".cw-bar-varsel-boks").waitFor();
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const boks = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const rammer = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const toast = boks(document.querySelector(".cw-bar-varsel-boks"));
    const mal = [".cw-bar-thread-wrap", ".demo-card", ".cw-bar-composer", ".cw-bar-statuspill"].flatMap((v) =>
      [...document.querySelectorAll(v)].map((el) => [v, boks(el)]));
    return { toast, dekker: mal.filter(([, b]) => rammer(toast, b)).map(([v]) => v), inne: toast[1] >= 0 };
  });
  krev(`${width}x${height} the desktop toast covers neither thread, proposal, field nor pills`, r.dekker.length === 0 && r.inne, r);
  if (mappe) await page.screenshot({ path: `${mappe}/bakgrunn-toast-desktop-${width}x${height}.png` });
  await ctx.close();
}

// Focus after a press: the pressed pill and «Åpne» go away, so the focus must go to the conversation, not to the page.
const ender = () => {
  const s = window.demoLager.les().samtaler.find((x) => x.id === "jobb-1");
  const t = s.traad.turer[0];
  window.demoLager.leggInn([{ id: "jobb-1", start: s.start, traad: { id: "jobb-1", turer: [{ ...t, tilstand: "ferdig", tekst: "Svar" }] } }]);
};
const fokusEtter = () => document.activeElement?.closest(".cw-bar-sheet") ? "ark"
  : document.activeElement?.classList.contains("cw-bar-field") ? "felt" : (document.activeElement?.tagName ?? "ingen");
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${base}?jobber=2`, { waitUntil: "networkidle" });
  await page.locator(".cw-bar-statuspill").first().focus();
  await page.keyboard.press("Enter");
  krev("desktop: after Enter on a pill the focus is in the field", (await page.evaluate(fokusEtter)) === "felt", await page.evaluate(fokusEtter));
  await page.evaluate(() => window.demoLager.ny());
  await page.evaluate(ender);
  await page.locator(".cw-bar-varsel-boks .cw-bar-link").focus();
  await page.keyboard.press("Enter");
  krev("desktop: after Enter on «Åpne» the focus is in the field", (await page.evaluate(fokusEtter)) === "felt", await page.evaluate(fokusEtter));
  await page.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${base}?jobber=2`, { waitUntil: "networkidle" });
  await page.evaluate(ender);
  await page.locator(".cw-bar-varsel-boks .cw-bar-link").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  krev("phone: after Enter on «Åpne» the focus is in the sheet", (await page.evaluate(fokusEtter)) === "ark", await page.evaluate(fokusEtter));
  await ctx.close();
}

// «Åpne» in the toast while the phone's sheet is already open: the sheet keeps the focus, and shows the other conversation.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${base}?jobber=2`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.demoLager.apne("jobb-0"));
  await page.waitForTimeout(500);
  await page.evaluate(ender);
  await page.locator(".cw-bar-varsel-boks .cw-bar-link").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  krev("phone, sheet open: after Enter on «Åpne» the focus is in the sheet", (await page.evaluate(fokusEtter)) === "ark", await page.evaluate(fokusEtter));
  krev("phone, sheet open: «Åpne» shows the other conversation", (await page.evaluate(() => window.demoLager.les().valgt)) === "jobb-1", null);
  await ctx.close();
}

// Reduced motion: the dot does not pulse.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await page.goto(`${base}?jobber=1`, { waitUntil: "networkidle" });
  const a = await page.evaluate(() => getComputedStyle(document.querySelector(".cw-bar-statuspill .cw-bar-dot")).animationName);
  krev("reduced motion: no pulse", a === "none", a);
  await page.close();
}
await browser.close();
await server.close();
process.exitCode = feil ? 1 : 0;
