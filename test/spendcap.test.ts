import { describe, it, expect, beforeEach } from "vitest";
import { checkSpendCap, recordUsage, __resetMemoryForTest } from "../server/spendcap";

// Day boundary fixed via injected `now` so the test is deterministic.
const DAY1 = Date.UTC(2026, 5, 18, 10, 0, 0); // 2026-06-18
const DAY2 = Date.UTC(2026, 5, 19, 10, 0, 0); // 2026-06-19

describe("spendcap (in-memory fallback)", () => {
  beforeEach(() => __resetMemoryForTest());

  it("allows while under budget and blocks once at/over budget", async () => {
    const opts = { tenantKey: "nora", dailyTokens: 100, now: DAY1 };
    expect(await checkSpendCap(opts)).toBe(true);
    recordUsage(opts, 60);
    expect(await checkSpendCap(opts)).toBe(true); // 60 < 100
    recordUsage(opts, 50); // total 110 >= 100
    expect(await checkSpendCap(opts)).toBe(false);
  });

  it("resets on a new day", async () => {
    const d1 = { tenantKey: "nora", dailyTokens: 100, now: DAY1 };
    recordUsage(d1, 200);
    expect(await checkSpendCap(d1)).toBe(false);
    const d2 = { tenantKey: "nora", dailyTokens: 100, now: DAY2 };
    expect(await checkSpendCap(d2)).toBe(true);
  });

  it("isolates tenants", async () => {
    const a = { tenantKey: "nora", dailyTokens: 100, now: DAY1 };
    const b = { tenantKey: "solveig", dailyTokens: 100, now: DAY1 };
    recordUsage(a, 200);
    expect(await checkSpendCap(a)).toBe(false);
    expect(await checkSpendCap(b)).toBe(true);
  });

  it("the month cap blocks over several days, and a new month starts at zero", async () => {
    const paa = (now: number) => ({ tenantKey: "nora", dailyTokens: 100, monthlyTokens: 150, now });
    recordUsage(paa(DAY1), 90);
    expect(await checkSpendCap(paa(DAY1))).toBe(true);
    recordUsage(paa(DAY2), 70); // under the day's 100, but 160 in the month
    expect(await checkSpendCap(paa(DAY2))).toBe(false);
    expect(await checkSpendCap(paa(Date.UTC(2026, 6, 1, 0, 0, 1)))).toBe(true);
  });

  it("day and month hold together: the day blocks although the month has room", async () => {
    const o = { tenantKey: "nora", dailyTokens: 100, monthlyTokens: 10_000 };
    recordUsage({ ...o, now: DAY1 }, 100);
    expect(await checkSpendCap({ ...o, now: DAY1 })).toBe(false);
    expect(await checkSpendCap({ ...o, now: DAY2 })).toBe(true);
  });

  it("without monthlyTokens nothing is held back over the month", async () => {
    const o = { tenantKey: "nora", dailyTokens: 100 };
    for (let d = 1; d <= 20; d++) recordUsage({ ...o, now: Date.UTC(2026, 5, d) }, 99);
    expect(await checkSpendCap({ ...o, now: Date.UTC(2026, 5, 20) })).toBe(true);
  });
});
