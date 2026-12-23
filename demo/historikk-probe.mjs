// Browser probe for earlier conversations (docs/bar-contract.md § Earlier conversations). Run:
// node demo/historikk-probe.mjs [folder for screenshots]. Exits 1 when
// - the box over the field, the list beside the conversation or the one in the phone's sheet is outside the screen,
// - a long title pushes its time or its button out, or a finger gets a target under 44px,
// - Esc closes the thread or the sheet and not the list, or the focus does not come back to the button,
// - opening, searching, deleting or «Ny samtale» does not do what it says, or a list that cannot be read says nothing.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error",
  server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const mappe = process.argv[2];
let feil = 0;
const krev = (navn, ok, verdi = null) => {
  if (!ok) feil += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${navn} ${JSON.stringify(verdi)}`);
};
const bilde = (page, navn) => (mappe ? page.screenshot({ path: `${mappe}/historikk-${navn}.png` }) : null);
/** The list inside the screen, and every row's parts inside its row. */
const maal = (page) => page.evaluate(() => {
  const liste = document.querySelector(".cw-hist-boks, .cw-hist-flate, .cw-hist-fast");
  const r = liste.getBoundingClientRect();
  const rader = [...liste.querySelectorAll("li")];
  return {
    inne: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5,
    boks: [r.left, r.top, r.right, r.bottom].map(Math.round), rader: rader.length,
    klemt: rader.filter((li) => [...li.querySelectorAll("time, .cw-hist-slett")]
      .some((el) => el.getBoundingClientRect().right > li.getBoundingClientRect().right + 0.5)).length,
    lavest: Math.min(...[...liste.querySelectorAll("button, input")].map((b) => Math.round(b.getBoundingClientRect().height))),
    sideveis: document.documentElement.scrollWidth - innerWidth,
  };
});

for (const [navn, width, height, touch, sok] of [
  ["bar", 1280, 800, false, ""], ["side", 1440, 900, false, "&egenside=side"], ["smal-side", 820, 1000, true, "&egenside=side"],
  ["telefonside", 390, 844, true, "&egenside=side"], ["ark", 390, 844, true, ""], ["ark-320", 320, 568, true, ""],
]) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  await page.goto(`${base}?historikk=9${sok}`, { waitUntil: "networkidle" });
  const ark = navn.startsWith("ark");
  if (ark) await page.locator(".cw-bar-pill").tap();
  const trykk = (l) => (touch ? l.tap() : l.click());
  const knapp = page.getByRole("button", { name: "Tidligere samtaler" });
  const fast = navn === "side";
  if (!fast) await trykk(knapp);
  const rad = page.locator(".cw-hist-rad");
  await rad.first().waitFor();
  await page.waitForTimeout(150);
  await bilde(page, navn);
  const m = await maal(page);
  krev(`${navn}: lista er i bildet med ni samtaler`, m.inne && m.rader === 9 && m.klemt === 0 && m.sideveis <= 0, m);
  if (touch) krev(`${navn}: store nok for en finger`, m.lavest >= 44, m.lavest);
  krev(`${navn}: gruppert`, (await page.locator(".cw-hist h3").allInnerTexts()).join() === "I dag,I går,Siste uke,Eldre");
  await page.locator(".cw-hist-sok").fill("projektor");
  krev(`${navn}: søket finner et spørsmål som ikke er tittelen`, (await rad.count()) === 1
    && /Finn ledige rom/.test(await rad.innerText()));
  await trykk(rad.first());
  await page.getByText("Svaret på «Finn ledige rom neste uke».").waitFor();
  if (!fast) krev(`${navn}: lista lukkes når samtalen er åpnet`, (await page.locator(".cw-hist").count()) === 0);
  if (!fast) {
    await trykk(knapp);
    await rad.first().waitFor();
    await page.keyboard.press("Escape");
    krev(`${navn}: Esc lukker bare lista`, (await page.locator(".cw-hist").count()) === 0
      && await page.getByText("Svaret på «Finn").isVisible());
    krev(`${navn}: fokus er tilbake på knappen`, await knapp.evaluate((b) => b === document.activeElement));
    await trykk(knapp);
    await rad.first().waitFor();
  } else await page.locator(".cw-hist-sok").fill("");
  krev(`${navn}: den åpne samtalen er merket`, (await page.locator('.cw-hist-rad[aria-current="true"]').innerText()).includes("Finn ledige rom"));
  if (!touch) {
    await rad.first().hover();
    krev(`${navn}: slettknappen står der klokkeslettet sto`, await page.locator(".cw-hist li").first().evaluate((li) => {
      const [t, s] = [li.querySelector("time"), li.querySelector(".cw-hist-slett")];
      return getComputedStyle(t).visibility === "hidden" && getComputedStyle(s).opacity === "1"
        && s.getBoundingClientRect().right <= li.getBoundingClientRect().right;
    }));
    krev(`${navn}: raden er like bred som lista`, await page.locator(".cw-hist li").last().evaluate((li) =>
      li.getBoundingClientRect().right - li.querySelector(".cw-hist-rad").getBoundingClientRect().right < 1));
  }
  const slett = page.getByRole("button", { name: "Slett «Hva haster i dag?»" }).first();
  if (!touch) await rad.first().hover();
  await trykk(slett);
  await bilde(page, `${navn}-slett`);
  await trykk(page.locator('.cw-hist-knapp[data-slag="slett"]'));
  await page.waitForFunction(() => document.querySelectorAll(".cw-hist-rad").length === 8);
  krev(`${navn}: slettet etter spørsmål`, true);
  await trykk(page.getByRole("button", { name: "Ny samtale" }));
  krev(`${navn}: «Ny samtale» gir en tom samtale`, (await page.locator(".cw-bar-thread").count()) === 0);
  await page.close();
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(`${base}?historikk=9&hent=feil`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Tidligere samtaler" }).click();
await page.getByText("Fikk ikke hentet samtalene.").waitFor();
krev("en liste som ikke kan leses sier fra, med Prøv igjen", await page.locator(".cw-hist").getByRole("button", { name: "Prøv igjen" }).isVisible());
await page.locator("h1").click();
krev("et trykk utenfor lukker lista", (await page.locator(".cw-hist").count()) === 0);
await browser.close();
await server.close();
console.log(feil ? `${feil} failed` : "all ok");
process.exit(feil ? 1 : 0);
