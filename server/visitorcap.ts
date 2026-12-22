import { alleUnder, tell, type Teller } from "./teller";

export type VisitorCapOptions = {
  /** Stable per-tenant identifier, as in `spendCap`. */
  tenantKey: string;
  /**
   * Tokens one IP address can use in the window. Required: it is the guard, as the session id comes from the browser.
   * Guests on the same wifi share an address: set it several times higher than `sessionTokens`.
   */
  ipTokens: number;
  /** Tokens one chat session can use in the window. */
  sessionTokens?: number | undefined;
  /** The window, counted from the first use. Default 24. */
  windowHours?: number | undefined;
  /** Injectable clock (ms). Defaults to Date.now(). */
  now?: number;
};

/** Who asks. `sessionId` comes from the browser, so it can be new for every request; the IP address cannot. */
export type Visitor = { ip: string; sessionId?: unknown };

const MAKS_ID = 100;

function tellere(o: VisitorCapOptions, v: Visitor): Teller[] {
  const ttlSeconds = Math.max(1, Math.round((o.windowHours ?? 24) * 60 * 60));
  const teller = (del: string, tokens: number): Teller =>
    ({ key: `visitor:${o.tenantKey}:${del}`, tokens, ttlSeconds, levetid: "forst" });
  const okt = typeof v.sessionId === "string" ? v.sessionId.slice(0, MAKS_ID) : "";
  return [
    ...(o.sessionTokens !== undefined && okt ? [teller(`s:${okt}`, o.sessionTokens)] : []),
    teller(`ip:${v.ip}`, o.ipTokens),
  ];
}

/** True if this session and this IP address are under their caps. Fails closed on error. Shared only with Upstash. */
export async function checkVisitorCap(o: VisitorCapOptions, v: Visitor): Promise<boolean> {
  return alleUnder(tellere(o, v), o.now);
}

/** Add to the visitor's counters. Background, never throws. */
export function recordVisitorUsage(o: VisitorCapOptions, v: Visitor, tokens: number): void {
  tell(tellere(o, v), tokens, o.now);
}
