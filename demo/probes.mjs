// Runs every browser probe in this folder (`*-probe.mjs`), so a new probe is part of CI by its name alone.
// Run: npm run probes [name …], e.g. `npm run probes fokus scroll`. Exits 1 when a probe fails, hangs, or none is found.
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SAMTIDIG = 2; // each probe starts its own server and Chromium; more at once makes the timed ones unreliable
const FRIST = 5 * 60_000;
const mappe = fileURLToPath(new URL(".", import.meta.url));
const valg = process.argv.slice(2);
const alle = readdirSync(mappe).filter((f) => f.endsWith("-probe.mjs")).map((f) => f.replace("-probe.mjs", "")).sort();
const ukjente = valg.filter((v) => !alle.includes(v));
if (!alle.length || ukjente.length) {
  console.error(ukjente.length ? `Unknown probe: ${ukjente.join(", ")}. Found: ${alle.join(", ")}` : "No probes found");
  process.exit(1);
}

function kjor(navn) {
  const start = Date.now();
  return new Promise((ferdig) => {
    // Its own process group, so a probe that hangs takes its Chromium with it.
    const barn = spawn(process.execPath, [`${mappe}${navn}-probe.mjs`], { detached: true });
    let ut = "";
    let hang = false;
    barn.stdout.on("data", (d) => { ut += d; });
    barn.stderr.on("data", (d) => { ut += d; });
    const frist = setTimeout(() => { hang = true; process.kill(-barn.pid, "SIGKILL"); }, FRIST);
    barn.on("close", (kode) => {
      clearTimeout(frist);
      ferdig({ navn, ut, ok: kode === 0, grunn: hang ? "timed out" : `exit ${kode}`, sek: Math.round((Date.now() - start) / 1000) });
    });
  });
}

const ko = valg.length ? [...new Set(valg)] : [...alle];
const antall = ko.length;
const feilet = [];
await Promise.all(Array.from({ length: SAMTIDIG }, async () => {
  while (ko.length) {
    const r = await kjor(ko.shift());
    console.log(`${r.ok ? "ok  " : "FAIL"} ${r.navn} (${r.sek}s)`);
    if (r.ok) continue;
    feilet.push(r.navn);
    console.log(`--- ${r.navn}: ${r.grunn}\n${r.ut.trimEnd()}\n---`);
  }
}));
console.log(feilet.length ? `${feilet.length} of ${antall} probes failed: ${feilet.join(", ")}` : `All ${antall} probes passed`);
process.exit(feilet.length ? 1 : 0);
