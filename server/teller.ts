import { Redis } from "@upstash/redis";
import { runBackground } from "./scheduler";

/**
 * A token counter with a lifetime, shared by every cap (day, month, session, IP address). Upstash/Redis when it is
 * configured, else a floor in this instance's memory. Fails closed: a counter that cannot be read counts as used up.
 */
export type Teller = {
  key: string;
  /** The cap for this counter. */
  tokens: number;
  ttlSeconds: number;
  /**
   * `forst`: the lifetime runs from the first use and later use does not extend it (a window for a visitor).
   * `forny`: every use sets it again (the key carries its own date).
   */
  levetid: "forst" | "forny";
};

let redis: Redis | null | undefined;
function getRedis(): Redis | null {
  if (redis !== undefined) return redis;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  redis = url && token ? new Redis({ url, token }) : null;
  return redis;
}

// In-memory floor (per serverless instance). Distributed accuracy needs Upstash.
type Post = { tokens: number; utloper: number };
const mem = new Map<string, Post>();
const RYDD_OVER = 5000;

/** For tests only: forgets the counters and which Redis was found. */
export function nullstillTellere(): void {
  mem.clear();
  redis = undefined;
}

let _warnedNoRedis = false;

function minne(key: string, now: number): number {
  const post = mem.get(key);
  if (!post) return 0;
  if (post.utloper > now) return post.tokens;
  mem.delete(key);
  return 0;
}

/** True when every counter is under its cap. */
export async function alleUnder(tellere: readonly Teller[], now = Date.now()): Promise<boolean> {
  if (tellere.length === 0) return true;
  const r = getRedis();
  if (r) {
    try {
      const brukt = await Promise.all(tellere.map((t) => r.get<number>(t.key)));
      const fulle = tellere.filter((t, i) => (brukt[i] ?? 0) >= t.tokens);
      // A full counter is not used again, so `tell` cannot give it back a lifetime it lost: done here.
      runBackground(Promise.all(fulle.filter((t) => t.levetid === "forst").map((t) => r.expire(t.key, t.ttlSeconds, "NX"))));
      return fulle.length === 0;
    } catch (err) {
      console.error("[spendcap] check failed (failing closed):", err);
      return false;
    }
  }
  if (!_warnedNoRedis) {
    _warnedNoRedis = true;
    console.warn(
      "[spendcap] no Upstash/Redis configured — cap is per-instance best-effort only, not globally enforced",
    );
  }
  return tellere.every((t) => minne(t.key, now) < t.tokens);
}

function minneTell(t: Teller, tokens: number, now: number): void {
  const brukt = minne(t.key, now);
  const utloper = t.levetid === "forst" ? mem.get(t.key)?.utloper : undefined;
  mem.set(t.key, { tokens: brukt + tokens, utloper: utloper ?? now + t.ttlSeconds * 1000 });
  if (mem.size > RYDD_OVER) for (const [k, p] of mem) if (p.utloper <= now) mem.delete(k);
}

/** Adds `tokens` to every counter. Background, never throws. */
export function tell(tellere: readonly Teller[], tokens: number, now = Date.now()): void {
  if (!tokens || tokens <= 0 || tellere.length === 0) return;
  const r = getRedis();
  if (!r) {
    for (const t of tellere) minneTell(t, tokens, now);
    return;
  }
  runBackground(Promise.all(tellere.map(async (t) => {
    await r.incrby(t.key, tokens);
    // NX on every use, not only on the first: a key that lost its lifetime (a call cut between the two) gets one back,
    // so nobody is locked out for good.
    if (t.levetid === "forst") await r.expire(t.key, t.ttlSeconds, "NX");
    else await r.expire(t.key, t.ttlSeconds);
  })));
}
