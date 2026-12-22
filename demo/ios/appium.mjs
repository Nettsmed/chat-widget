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
  const { status, value } = await new Promise((ok, nei) => {
    const valg = { method: metode, headers: { "content-type": "application/json" } };
    const req = request(SERVER + sti, valg, async (res) => {
      try {
        const tekst = Buffer.concat(await res.toArray()).toString("utf8");
        ok({ status: res.statusCode, value: JSON.parse(tekst).value });
      } catch (f) { nei(new DriverFeil(`${metode} ${sti}: ${f.message}`)); }
    });
    req.setTimeout(20 * 60_000, () => req.destroy(new Error(`${metode} ${sti}: no answer`)));
    req.on("error", (f) => nei(new DriverFeil(f.message))).end(kropp && JSON.stringify(kropp));
  });
  // A script that throws in the page is the page's fault, not the driver's.
  if (value?.error === "javascript error") throw new Error(`the page: ${value.message}`);
  if (status >= 400) throw new DriverFeil(`${metode} ${sti}: ${value?.message ?? status}`);
  return value;
}

/** Opens the session. `native` speaks to the device and `web` to the page in Safari. */
async function kobleTil({ enhet, ios, wda }) {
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
  const web = async (metode, sti, kropp) => { await bytt(false); return kall(metode, okt + sti, kropp); };
  return { native, web, capabilities, slutt: () => kall("DELETE", okt) };
}

/** What XCUITest sees on the screen: elements, their frames and the keyboard. */
function lagSkjerm(native) {
  let snudd = null;
  const rett = (b) => (snudd ? { x: b.y, y: Math.min(snudd.width, snudd.height) - b.x - b.width,
    width: b.height, height: b.width } : b);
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
    const paaTvers = r.height > r.width;
    snudd = paaTvers ? (await native("GET", "/window/rect")) : null;
    const barer = await finn('type == "XCUIElementTypeToolbar" OR name BEGINSWITH "CapsuleNavigationBar"');
    const topper = (await Promise.all(barer.map(ramme))).filter((b) => b?.height > 0).map(rett).map((b) => b.y);
    if (paaTvers) console.log("SNUDD", JSON.stringify({ r, snudd, topper }));
    return { ...rett(r), dekker: Math.min(rett(r).y, ...topper) };
  };
  /** The middle of a key on the software keyboard, by its name in any case. */
  const tast = async (navn) => {
    const over = (await til(tastatur))?.y ?? Infinity;
    const knapper = await finn(`type IN {"XCUIElementTypeButton", "XCUIElementTypeKey"} AND name ==[c] "${navn}"`);
    const r = (await Promise.all(knapper.map(ramme))).map((k) => k && rett(k)).find((k) => k && k.y >= over);
    if (!r) throw new Error(`the keyboard has no «${navn}» key`);
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  /** Closes the tip iOS 26 Safari shows some seconds after its first page: it covers the pill. */
  const lukkTips = async (ms) => {
    const kryss = async () => (await finn('type == "XCUIElementTypeButton" AND label == "Close"'))[0];
    if (!await til(kryss, ms)) return "none";
    const borte = await til(async () => {
      const el = await kryss();
      if (el) await native("POST", `/element/${el}/click`, {}).catch(() => {}); // it may be on its way out already
      return !el;
    }, 60_000);
    if (!borte) throw new DriverFeil("Safari's first-run tip did not close");
    return "closed";
  };
  return { finn, ramme, tastatur, tast, lukkTips };
}

export async function startSafari(valg) {
  const { native, web, capabilities, slutt } = await kobleTil(valg);
  const { finn, ramme, tastatur, tast, lukkTips } = lagSkjerm(native);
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
    side: (f, ...args) => web("POST", "/execute/sync", { script: `return (${f}).apply(null, arguments)`, args }),
    apne: (url) => web("POST", "/url", { url }),
    tastatur,
    tast,
    lukkTips,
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
    /** Where the element with this accessibility label is on the screen, or null. */
    ramme: async (navn) => {
      const [el] = await finn(`label == "${navn}"`);
      return el ? ramme(el) : null;
    },
    roter: (vei) => native("POST", "/orientation", { orientation: vei }),
    knappenavn: async () => Promise.all((await finn('type IN {"XCUIElementTypeButton"} AND visible == 1'))
      .map((el) => native("GET", `/element/${el}/attribute/name`).catch(() => null))),
    /** The screen as XCUITest sees it, to find out why a step got stuck. */
    kilde: () => native("GET", "/source"),
    /** What the device's screen shows: Safari's own bars and the keyboard included. */
    bilde: (fil) => kjor("xcrun", ["simctl", "io", capabilities.udid, "screenshot", fil])
      .catch((feil) => { throw new DriverFeil(feil.message); }),
    slutt,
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
