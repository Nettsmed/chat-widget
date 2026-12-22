// The counters behind the caps against a Redis that remembers lifetimes: what is written, and that a dead Redis closes.
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ data: new Map<string, number>(), ttl: new Map<string, number>(), dod: false }));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(k: string) { if (m.dod) throw new Error("down"); return m.data.get(k) ?? null; }
    async incrby(k: string, n: number) { m.data.set(k, (m.data.get(k) ?? 0) + n); return m.data.get(k); }
    async expire(k: string, s: number, valg?: string) {
      if (valg === "NX" && m.ttl.has(k)) return 0;
      m.ttl.set(k, s);
      return 1;
    }
  },
}));
import { checkSpendCap, recordUsage } from "../server/spendcap";
import { nullstillTellere } from "../server/teller";
import { checkVisitorCap, recordVisitorUsage } from "../server/visitorcap";

const tick = () => new Promise((r) => setTimeout(r, 0));
beforeEach(() => {
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://x");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "t");
  m.data.clear();
  m.ttl.clear();
  m.dod = false;
  nullstillTellere();
});
afterEach(() => { vi.unstubAllEnvs(); nullstillTellere(); });

it("the daily key is the one 0.24 used, so a running day goes on counting", async () => {
  recordUsage({ tenantKey: "t", dailyTokens: 10, monthlyTokens: 100, now: Date.UTC(2026, 11, 22) }, 7);
  await tick();
  expect(Object.fromEntries(m.data)).toEqual({ "spend:t:2026-12-22": 7, "spend:t:2026-12": 7 });
});

it("later use does not extend a visitor's window, and a key that lost its lifetime gets one back", async () => {
  const o = { tenantKey: "t", ipTokens: 100, windowHours: 2 };
  recordVisitorUsage(o, { ip: "1.1.1.1" }, 5);
  await tick();
  expect(m.ttl.get("visitor:t:ip:1.1.1.1")).toBe(7200);
  m.ttl.set("visitor:t:ip:1.1.1.1", 60); // most of the window has passed
  recordVisitorUsage(o, { ip: "1.1.1.1" }, 5);
  await tick();
  expect(m.ttl.get("visitor:t:ip:1.1.1.1")).toBe(60);
  m.ttl.clear();
  recordVisitorUsage(o, { ip: "1.1.1.1" }, 5);
  await tick();
  expect(m.ttl.get("visitor:t:ip:1.1.1.1")).toBe(7200);
});

it("nobody is locked out for good: a full counter without a lifetime gets one when it is read", async () => {
  const o = { tenantKey: "t", ipTokens: 100, windowHours: 2 };
  m.data.set("visitor:t:ip:1.1.1.1", 500); // the first use took it past the cap, and the call was cut before `expire`
  expect(await checkVisitorCap(o, { ip: "1.1.1.1" })).toBe(false);
  await tick();
  expect(m.ttl.get("visitor:t:ip:1.1.1.1")).toBe(7200);
  m.ttl.set("visitor:t:ip:1.1.1.1", 60);
  await checkVisitorCap(o, { ip: "1.1.1.1" });
  await tick();
  expect(m.ttl.get("visitor:t:ip:1.1.1.1")).toBe(60);
});

it("a dead Redis closes both caps", async () => {
  const feil = vi.spyOn(console, "error").mockImplementation(() => {});
  m.dod = true;
  expect(await checkSpendCap({ tenantKey: "t", dailyTokens: 10 })).toBe(false);
  expect(await checkVisitorCap({ tenantKey: "t", ipTokens: 10 }, { ip: "1.1.1.1" })).toBe(false);
  feil.mockRestore();
});
