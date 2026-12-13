/**
 * Fixed-window rate limiter decision. Adapted from DRepTalk (Apache-2.0).
 */

export interface RateWindow {
  start: number;
  count: number;
}

export function decideRate(
  prev: RateWindow | null,
  opts: { max: number; windowSec: number; now: number },
): { allowed: boolean; next: RateWindow } {
  const { max, windowSec, now } = opts;
  if (max < 1) {
    return { allowed: false, next: prev ?? { start: now, count: 0 } };
  }
  if (prev === null || now - prev.start >= windowSec * 1000) {
    return { allowed: true, next: { start: now, count: 1 } };
  }
  if (prev.count >= max) {
    return { allowed: false, next: prev };
  }
  return { allowed: true, next: { start: prev.start, count: prev.count + 1 } };
}

export async function checkRate(
  ns: DurableObjectNamespace,
  key: string,
  opts: { max: number; windowSec: number; now: number },
): Promise<boolean> {
  const stub = ns.get(ns.idFromName(`rate:${key}`)) as DurableObjectStub & {
    limit(opts: { max: number; windowSec: number; now: number }): Promise<boolean>;
  };
  return stub.limit(opts);
}
