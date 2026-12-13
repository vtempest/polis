/**
 * Dev/reference entry that exports RateLimiter.
 * Production uses `.open-next/worker.js` after `npm run build:worker`
 * (see scripts/patch-worker-entry.mjs).
 */
export { RateLimiter } from "./lib/rateLimiterDO";
