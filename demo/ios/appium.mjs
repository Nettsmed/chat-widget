// A small WebDriver client for Appium's XCUITest driver: Safari in an iOS simulator, driven by native touches.
// Coordinates given to the gestures are points on the device's screen, not px in the page.
import { execFile } from "node:child_process";
import { request } from "node:http";
import { setTimeout as vent } from "node:timers/promises";
import { promisify } from "node:util";

const kjor = promisify(execFile);
const SERVER = "http://127.0.0.1:4723";

/** Appium, the simulator or Safari let us down: it says nothing about the bar. */
export class DriverFeil extends Error {}

/** One WebDriver call. Not `fetch`: it gives up after 5 minutes, and starting a simulator can take longer. */
async function kall(metode, sti, kropp) {
  const svar = await new Promise((ok, nei) => {
    const valg = { method: metode, headers: { "content-type": "application/json" } };
    const req = request(SERVER + sti, valg, async (res) => {
      ok({ status: res.statusCode, tekst: Buffer.concat(await res.toArray()).toString("utf8") });
    });
    req.setTimeout(20 * 60_000, () => req.destroy(new Error(`${metode} ${sti}: no answer`)));
    req.on("error", (f) => nei(new DriverFeil(f.message))).end(kropp && JSON.stringify(kropp));
  });
  const { value } = JSON.parse(svar.tekst);
  if (svar.status >= 400) throw new DriverFeil(`${metode} ${sti}: ${value?.message ?? svar.status}`);
  return value;
}

export async function startSafari({ enhet, ios, wda }) {
  const { sessionId, capabilities } = await kall("POST", "/session", { capabilities: { alwaysMatch: {
    platformName: "iOS", browserName: "Safari", "appium:automationName": "XCUITest",
    "appium:deviceName": enhet, "appium:platformVersion": ios, "appium:newCommandTimeout": 600,
    // With a hardware keyboard connected the software keyboard never shows.
    "appium:connectHardwareKeyboard": false, "appium:forceSimulatorSoftwareKeyboardPresence": true,
    "appium:simulatorStartupTimeout": 600_000, "appium:wdaLaunchTimeout": 900_000,
    // Appium's own build of its helper app, if given: compiling it on the runner takes minutes and can fail.
    ...(wda ? { "appium:usePreinstalledWDA": true, "appium:prebuiltWDAPath": wda } : {}),
    "appium:wdaConnectionTimeout": 600_000, "appium:webviewConnectTimeout": 60_000,
  } } });
  const okt = `/session/${sessionId}`;
  let kontekst = null;
  const bytt = async (native) => {
    const navn = native ? "NATIVE_APP" : (await kall("GET", `${okt}/contexts`)).find((k) => k.startsWith("WEBVIEW"));
    if (!navn) throw new DriverFeil("Safari has no web context");
    if (kontekst !== navn) await kall("POST", `${okt}/context`, { name: navn });
    kontekst = navn;
  };
  const native = async (metode, sti, kropp) => { await bytt(true); return kall(metode, okt + sti, kropp); };
  /** Ids of the elements on the screen that match an NSPredicate. */
  const finn = async (vilkar) => (await native("POST", "/elements", { using: "-ios predicate string", value: vilkar }))
    .map((el) => Object.values(el)[0]);
  const ramme = (el) => native("GET", `/element/${el}/rect`).catch(() => null);
  /**
   * The keyboard's frame on the screen once it stands still, or null when it is down. `dekker` is the top of what
   * covers the page: Safari's bars float over it, above the keys.
   */
  const tastatur = async () => {
    const [el] = await finn('type == "XCUIElementTypeKeyboard"');
    const r = el && await ramme(el);
    await vent(300);
    const igjen = el && await ramme(el);
    if (!r || r.y !== igjen?.y) return null;
    const barer = await finn('type == "XCUIElementTypeToolbar" OR name BEGINSWITH "CapsuleNavigationBar"');
    const topper = (await Promise.all(barer.map(ramme))).filter((b) => b?.height > 0).map((b) => b.y);
    return { ...r, dekker: Math.min(r.y, ...topper) };
  };
  /** The middle of a key on the software keyboard, by its name in any case. */
  const tast = async (navn) => {
    const over = (await til(tastatur))?.y ?? Infinity;
    const knapper = await finn(`type IN {"XCUIElementTypeButton", "XCUIElementTypeKey"} AND name ==[c] "${navn}"`);
    const r = (await Promise.all(knapper.map(ramme))).find((k) => k && k.y >= over);
    if (!r) throw new Error(`the keyboard has no «${navn}» key`);
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  /** One finger along `punkter`: [x, y, ms since the point before]. The first is where it lands. */
  const finger = (punkter) => native("POST", "/actions", { actions: [{
    type: "pointer", id: "finger", parameters: { pointerType: "touch" }, actions: punkter.flatMap(([x, y, ms], i) => {
      const flytt = { type: "pointerMove", duration: ms, x: Math.round(x), y: Math.round(y) };
      return i === 0 ? [flytt, { type: "pointerDown", button: 0 }] : [flytt];
    }).concat({ type: "pointerUp", button: 0 }),
  }] });
  return {
    versjon: `${capabilities.deviceName}, iOS ${capabilities.platformVersion}`,
    finger,
    trykk: (x, y) => finger([[x, y, 0], [x, y, 60]]),
    side: async (f, ...args) => {
      await bytt(false);
      return kall("POST", `${okt}/execute/sync`, { script: `return (${f}).apply(null, arguments)`, args });
    },
    apne: async (url) => { await bytt(false); await kall("POST", `${okt}/url`, { url }); },
    tastatur,
    /** Puts a whole text in the focused field at once. iOS takes the keyboard down and up again around it. */
    settInn: async (tekst) => {
      const [felt] = await finn('type == "XCUIElementTypeTextView"');
      if (!felt) throw new Error("no text field has the keyboard");
      await native("POST", `/element/${felt}/value`, { text: tekst });
    },
    /** XCTest's own flick, `fart` points per second. A quick chain of moves would reach the page in one instant. */
    rykk: ([fromX, fromY], [toX, toY], fart) => native("POST", "/execute/sync", {
      script: "mobile: dragFromToWithVelocity",
      args: [{ fromX, fromY, toX, toY, velocity: fart, pressDuration: 0, holdDuration: 0 }],
    }),
    tast,
    /** Where the element with this accessibility label is on the screen, or null. */
    ramme: async (navn) => {
      const [el] = await finn(`label == "${navn}"`);
      return el ? ramme(el) : null;
    },
    /** Closes the tip iOS 26 Safari shows some seconds after its first page: it covers the pill. */
    lukkTips: async () => {
      const kryss = async () => (await finn('type == "XCUIElementTypeButton" AND label == "Close"'))[0];
      if (!await til(kryss, 12_000)) return "none";
      const borte = await til(async () => {
        const el = await kryss();
        if (el) await native("POST", `/element/${el}/click`, {});
        return !el;
      }, 60_000);
      if (!borte) throw new DriverFeil("Safari's first-run tip did not close");
      return "closed";
    },
    /** The screen as XCUITest sees it, to find out why a step got stuck. */
    kilde: () => native("GET", "/source"),
    /** What the device's screen shows: Safari's own bars and the keyboard included. */
    bilde: (fil) => kjor("xcrun", ["simctl", "io", capabilities.udid, "screenshot", fil]),
    slutt: () => kall("DELETE", okt),
  };
}

/** Polls until `f` gives something truthy. Null when it never does. */
export async function til(f, ms = 15_000) {
  for (const slutt = Date.now() + ms; Date.now() < slutt; await vent(250)) {
    const svar = await f();
    if (svar) return svar;
  }
  return null;
}
