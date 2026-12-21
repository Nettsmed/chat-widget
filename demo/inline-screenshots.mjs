// Screenshots of the inline card's states at 1280 and 390 px. Called by screenshots.mjs with its browser and server.
const BREDDER = [[1280, 800], [390, 844]];

/** Marks the demo paragraph the way a user's drag ends: a real selection in the editable text. */
async function marker(page) {
  await page.evaluate(() => {
    const p = document.querySelector("#mal");
    p.closest("[contenteditable]").focus();
    getSelection().selectAllChildren(p);
  });
  await page.locator(".cw-inline-pille").waitFor();
}

const fase = (page, f) => page.locator(`.cw-inline-kort[data-fase="${f}"]`).waitFor({ timeout: 15000 });
const velg = (page, navn) => page.getByRole("button", { name: navn }).click();

/** State → scenario and the steps after the text is marked. */
const TILSTANDER = {
  pille: ["normal", async () => {}],
  liste: ["normal", async (p) => { await velg(p, "Spør AI"); }],
  under: ["normal", async (p) => { await velg(p, "Spør AI"); await velg(p, "Endre tone"); }],
  venter: ["treg", async (p) => { await start(p); await p.getByText("Skriver om").waitFor(); }],
  skriver: ["normal", async (p) => { await start(p); await p.locator(".cw-inline-tekst", { hasText: "også å" }).waitFor(); }],
  ferdig: ["normal", async (p) => { await start(p); await fase(p, "ferdig"); }],
  lang: ["lang", async (p) => { await start(p); await fase(p, "ferdig"); }],
  forklaring: ["normal", async (p) => { await start(p, "Forklar"); await fase(p, "ferdig"); }],
  ekstra: ["normal", async (p) => { await start(p); await fase(p, "ferdig"); await velg(p, "Be om endring"); }],
  stoppet: ["treg", async (p) => { await start(p); await velg(p, "Stopp"); await fase(p, "stoppet"); }],
  feil: ["feil", async (p) => { await start(p); await fase(p, "feil"); }],
  angre: ["normal", async (p) => { await start(p); await velg(p, "Godta"); await p.getByText("Angre").waitFor(); }],
};

async function start(page, handling = "Skriv bedre") {
  await velg(page, "Spør AI");
  await velg(page, handling);
}

export async function inlineBilder(browser, base, out) {
  for (const [width, height] of BREDDER) {
    const mobil = width < 760;
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: "light", hasTouch: mobil });
    for (const [navn, [scenario, steg]] of Object.entries(TILSTANDER)) {
      const page = await ctx.newPage();
      await page.goto(`${base}inline.html?scenario=${scenario}`, { waitUntil: "networkidle" });
      await marker(page);
      await steg(page);
      await page.mouse.move(0, 0);
      await page.screenshot({ path: `${out}inline-${navn}-${width}.png` });
      await page.close();
    }
    await ctx.close();
  }
}
