/**
 * Atomic rate-limit Durable Object. Adapted from DRepTalk (Apache-2.0).
 */
import { DurableObject } from "cloudflare:workers";
import { decideRate, type RateWindow } from "./rate";

const STATE_KEY = "w";

export class RateLimiter extends DurableObject {
  async limit(opts: { max: number; windowSec: number; now: number }): Promise<boolean> {
    const prev = (await this.ctx.storage.get<RateWindow>(STATE_KEY)) ?? null;
    const { allowed, next } = decideRate(prev, opts);
    if (next !== prev) {
      await this.ctx.storage.put(STATE_KEY, next);
    }
    return allowed;
  }

  async peek(opts: { max: number; windowSec: number; now: number }): Promise<boolean> {
    const prev = (await this.ctx.storage.get<RateWindow>(STATE_KEY)) ?? null;
    return decideRate(prev, opts).allowed;
  }
}
