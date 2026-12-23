// Browser probe for the reading format: what jsdom cannot see. Run: node demo/lese-probe.mjs [folder for screenshots].
// Exits 1 when, on a phone or a computer,
// - the pill, the card or the place a link points to is outside the screen, or the panel lies over the text,
// - the marked text loses its mark while the card has the focus, or does not follow the question to the panel,
// - a stopped or broken answer loses its text or does not say so,
// - the field at the foot does not open the panel, stands beside the text, or stays over the signing,
// - ⌘J or Esc does not work, the page scrolls sideways, or the console has an error.
import { chromium } from "playwright";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ root: fileURLToPath(new URL(".", import.meta.url)), logLevel: "error", server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const url = `${server.resolvedUrls.local[0]}lese.html`;
const mappe = process.argv[2];
const feil = [];
const sjekk = (navn, ok, info = "") => { console.log(ok ? "ok  " : "FEIL", navn, ok ? "" : info); if (!ok) feil.push(navn); };
const browser = await chromium.launch();

async function marker(page, id, fra = 0, til) {
  await page.evaluate(([i, f, t]) => {
    const el = document.getElementById(i);
    el.scrollIntoView({ block: "center" });
    const node = [...el.querySelectorAll("*"), el].flatMap((x) => [...x.childNodes]).filter((n) => n.nodeType === 3).sort((a, b) => b.length - a.length)[0];
    const r = document.createRange();
    r.setStart(node, f); r.setEnd(node, t ?? node.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }, [id, fra, til]);
}
const bilde = (page, navn) => (mappe ? page.screenshot({ path: `${mappe}/${navn}.png` }) : null);
const iBildet = (page, sel) => page.locator(sel).evaluate((e) => {
  const r = e.getBoundingClientRect();
  return { ok: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5, r: [r.left, r.top, r.right, r.bottom].map(Math.round), v: [innerWidth, innerHeight] };
});

for (const [navn, vp, touch] of [["390", { width: 390, height: 844 }, true], ["1280", { width: 1280, height: 860 }, false]]) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, locale: "nb-NO" });
  const page = await ctx.newPage();
  const konsoll = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) konsoll.push(m.text()); });
  page.on("pageerror", (e) => konsoll.push(String(e)));
  await page.goto(url);
  await page.waitForSelector("h1");
  await page.waitForTimeout(300);
  await bilde(page, `${navn}-1-start`);
  const trykk = (l) => (touch ? l.tap() : l.click());
  const kort = page.locator(".cw-inline-kort");
  const fot = page.locator(".cw-lese-felt input");
  const [f, d] = await page.evaluate(() => [".cw-lese-felt", ".ark"].map((v) => { const r = document.querySelector(v).getBoundingClientRect(); return r.left + r.width / 2; }));
  sjekk(`${navn} feltet står midt over teksten`, Math.abs(f - d) < 1.5, `${f} ${d}`);

  await marker(page, "p6-1");
  await page.locator(".cw-inline-pille").waitFor();
  const pille = await iBildet(page, ".cw-inline-pille");
  sjekk(`${navn} pillen er i bildet`, pille.ok, JSON.stringify(pille));
  await bilde(page, `${navn}-2-pille`);
  await trykk(page.locator(".cw-inline-pille"));
  await kort.waitFor();
  await page.waitForTimeout(350);
  await bilde(page, `${navn}-3-kort`);
  await trykk(page.getByRole("button", { name: "Forklar enklere" }));
  await page.locator('.cw-inline-kort[data-fase="ferdig"]').waitFor({ timeout: 15000 });
  const svar = await kort.innerText();
  sjekk(`${navn} forklaringen kom ved teksten`, /30\. juni/.test(svar), svar);
  sjekk(`${navn} forbeholdet står i kortet`, /laget av KI/.test(svar), svar);
  sjekk(`${navn} teksten er merket mens kortet er åpent`, await page.evaluate(() => CSS.highlights.has("cw-lese")));
  await page.waitForTimeout(350);
  await bilde(page, `${navn}-4-svar`);
  const plass = await iBildet(page, ".cw-inline-kort");
  sjekk(`${navn} kortet er i bildet`, plass.ok, JSON.stringify(plass));

  await trykk(page.getByRole("button", { name: "Spør videre" }));
  const panel = page.locator(touch ? ".cw-bar-sheet" : ".cw-lese-dokk");
  await panel.waitFor();
  await page.waitForTimeout(400);
  sjekk(`${navn} sitatet fulgte med`, /Begge parter kan si opp/.test(await panel.locator(".cw-lese-sitat").innerText()));
  sjekk(`${navn} svaret fulgte med`, /30\. juni/.test(await panel.innerText()));
  sjekk(`${navn} kortet er lukket`, (await kort.count()) === 0);
  await bilde(page, `${navn}-5-videre`);
  if (!touch) {
    const [a, d] = await page.evaluate(() => [document.querySelector(".ark").getBoundingClientRect().right, document.querySelector(".cw-lese-dokk").getBoundingClientRect().left]);
    sjekk(`${navn} panelet dekker ikke teksten`, a <= d, `${a} ${d}`);
  }
  await panel.locator("textarea").fill("Hva er ikke med i prisen?");
  await trykk(panel.getByRole("button", { name: "Send" }));
  await panel.getByRole("button", { name: "Stopp" }).waitFor();
  await panel.getByRole("button", { name: "Send" }).waitFor({ timeout: 15000 });
  sjekk(`${navn} svar i panelet`, /punkt\s2\.3/.test(await panel.innerText()));
  await bilde(page, `${navn}-6-panel`);
  await trykk(panel.getByRole("link", { name: "punkt 4.2" }));
  await page.waitForTimeout(900);
  const mal = await iBildet(page, "#p4-2");
  sjekk(`${navn} kilden vises i dokumentet`, mal.ok, JSON.stringify(mal));
  await bilde(page, `${navn}-7-kilde`);

  // Stop, a cut answer, a failed one: in the card.
  if (!touch) { await page.keyboard.press("Escape"); if (await page.locator(".cw-lese-dokk").count()) await page.locator(".cw-lese-dokk").getByRole("button", { name: "Lukk" }).click(); }
  const spor = async (id) => {
    await marker(page, id);
    await page.locator(".cw-inline-pille").waitFor();
    await trykk(page.locator(".cw-inline-pille"));
    await trykk(page.getByRole("button", { name: "Hva betyr det for oss?" }));
  };
  await spor("p3-2");
  await page.waitForFunction(() => (document.querySelector(".cw-inline-tekst")?.textContent ?? "").length > 30);
  await trykk(kort.getByRole("button", { name: "Stopp" }));
  const stoppet = await kort.innerText();
  sjekk(`${navn} stoppet svar beholder teksten og sier fra`, /Stoppet/.test(stoppet) && /tirsdag/.test(stoppet), stoppet);
  await trykk(kort.getByRole("button", { name: "Lukk" }));
  await page.selectOption("#utfall", "brutt");
  await spor("p7-1");
  await page.locator('.cw-inline-kort[data-fase="feil"]').waitFor({ timeout: 8000 });
  const brutt = await kort.innerText();
  sjekk(`${navn} brutt svar beholder teksten og sier fra`, /Går noe galt/.test(brutt) && /stoppet før det var ferdig/.test(brutt) && /Prøv igjen/.test(brutt), brutt);
  await page.waitForTimeout(300);
  await bilde(page, `${navn}-8-brutt`);
  await page.selectOption("#utfall", "svar");
  await trykk(kort.getByRole("button", { name: "Prøv igjen" }));
  await page.locator('.cw-inline-kort[data-fase="ferdig"]').waitFor({ timeout: 15000 });
  await trykk(kort.getByRole("button", { name: "Lukk" }));

  // A free question the agreement does not answer.
  await marker(page, "p2-1");
  await page.locator(".cw-inline-pille").waitFor();
  await trykk(page.locator(".cw-inline-pille"));
  await kort.locator("input").fill("Hvem er advokaten deres?");
  await kort.locator("input").press("Enter");
  await page.locator('.cw-inline-kort[data-fase="ferdig"]').waitFor({ timeout: 15000 });
  const ukjent = await kort.innerText();
  sjekk(`${navn} fritt spørsmål er en forklaring uten Godta`, /ikke noe om det/.test(ukjent) && !/Godta/.test(ukjent), ukjent);
  await page.waitForTimeout(300);
  await bilde(page, `${navn}-9-ukjent`);
  sjekk(`${navn} veien til et menneske er en lenke`, (await kort.getByRole("link", { name: "Spør Eksempelbyrået" }).getAttribute("href")) === "mailto:hei@eksempel.example");
  await trykk(kort.getByRole("button", { name: "Lukk" }));

  // The field at the foot gives way to the signing, and comes back.
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.locator('.cw-lese-felt[data-borte="true"]').waitFor({ state: "attached", timeout: 3000 }).catch(() => {});
  sjekk(`${navn} feltet viker for signeringen`, await page.locator(".cw-lese-felt").evaluate((e) => e.inert && e.dataset.borte === "true"));
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.locator(".cw-lese-felt:not([data-borte])").waitFor({ timeout: 3000 });

  // The field at the foot, the shortcut, the article.
  await fot.fill("Hvordan sier vi opp?");
  await fot.press("Enter");
  await panel.waitFor();
  await page.waitForFunction(() => /punkt\s6\.2/.test(document.querySelector(".cw-lese")?.textContent ?? ""), null, { timeout: 15000 });
  sjekk(`${navn} feltet nederst åpner panelet med svaret`, true);
  if (!touch) {
    await page.keyboard.press("Control+j"); await page.waitForTimeout(200);
    sjekk(`${navn} ⌘J lukker`, (await page.locator(".cw-lese-dokk").count()) === 0);
    await page.keyboard.press("Control+j"); await page.waitForTimeout(200);
    sjekk(`${navn} ⌘J åpner`, (await page.locator(".cw-lese-dokk").count()) === 1);
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    sjekk(`${navn} Esc lukker`, (await page.locator(".cw-lese-dokk").count()) === 0);
  } else await panel.getByRole("button", { name: "Lukk" }).tap();
  await trykk(page.getByRole("button", { name: "Hjelpeartikkel" }));
  await page.waitForTimeout(300);
  await bilde(page, `${navn}-10-hjelp`);
  await fot.fill("Koden virker ikke");
  await fot.press("Enter");
  await panel.waitFor();
  await page.waitForFunction(() => /Koden regnes ut/.test(document.querySelector(".cw-lese")?.textContent ?? ""), null, { timeout: 15000 });
  sjekk(`${navn} artikkelen har samme felt nederst`, true);
  await page.waitForTimeout(300);
  await bilde(page, `${navn}-12-hjelp-panel`);
  await trykk(panel.getByRole("button", { name: "Lukk" }));
  await marker(page, "h3-3");
  await page.locator(".cw-inline-pille").waitFor();
  await trykk(page.locator(".cw-inline-pille"));
  await trykk(page.getByRole("button", { name: "Forklar enklere" }));
  await page.locator('.cw-inline-kort[data-fase="ferdig"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(300);
  await bilde(page, `${navn}-11-hjelp-kort`);
  const bred = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  sjekk(`${navn} ingen sideveis rulling`, bred <= 0, String(bred));
  sjekk(`${navn} ingen feil i konsollen`, konsoll.length === 0, konsoll.join(" | "));
  await ctx.close();
}
await browser.close();
await server.close();
console.log(feil.length ? `${feil.length} feil` : "alt ok");
process.exit(feil.length ? 1 : 0);
