import { alleUnder, nullstillTellere, tell, type Teller } from "./teller";

export type SpendCapOptions = {
  /** Stable per-tenant identifier (e.g. "nora", "solveig", "tilbud"). */
  tenantKey: string;
  /** Daily token budget for this tenant. The day is UTC. */
  dailyTokens: number;
  /** Token budget for the calendar month (UTC), beside the daily one. Unset: no monthly cap. */
  monthlyTokens?: number | undefined;
  /** Injectable clock (ms). Defaults to Date.now(). */
  now?: number;
};

const DAG = 60 * 60 * 24;

function tellere(o: SpendCapOptions): Teller[] {
  const ymd = new Date(o.now ?? Date.now()).toISOString().slice(0, 10);
  const nokkel = (del: string) => `spend:${o.tenantKey}:${del}`;
  return [
    { key: nokkel(ymd), tokens: o.dailyTokens, ttlSeconds: 60 * 60 * 26, levetid: "forny" }, // ~26h: cleans itself
    ...(o.monthlyTokens === undefined ? [] : [
      { key: nokkel(ymd.slice(0, 7)), tokens: o.monthlyTokens, ttlSeconds: DAG * 32, levetid: "forny" } as const,
    ]),
  ];
}

export function __resetMemoryForTest(): void {
  nullstillTellere();
}

/**
 * True if the tenant is under its daily, and when set its monthly, token budget. Fails closed on error.
 *
 * **Cross-instance enforcement requires Upstash/Redis.**
 * Set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (or
 * `KV_REST_API_URL` + `KV_REST_API_TOKEN`). Without Redis the cap is a
 * per-instance best-effort floor — N serverless instances each enforce the
 * full `dailyTokens` limit independently, so the effective cap is N×dailyTokens.
 */
export async function checkSpendCap(o: SpendCapOptions): Promise<boolean> {
  return alleUnder(tellere(o), o.now);
}

/** Add to the tenant's token counters. Background, never throws. */
export function recordUsage(o: SpendCapOptions, tokens: number): void {
  tell(tellere(o), tokens, o.now);
}
