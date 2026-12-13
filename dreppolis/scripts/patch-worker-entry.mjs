/**
 * After OpenNext build, wrap `.open-next/worker.js` so we can:
 * - export RateLimiter Durable Object
 * - run clustering + Koios ingest on the Workers cron trigger
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workerPath = resolve(root, ".open-next/worker.js");
const marker = "/* dreppolis-patched */";

if (!existsSync(workerPath)) {
  console.error("Missing .open-next/worker.js — run opennextjs-cloudflare build first");
  process.exit(1);
}

const original = readFileSync(workerPath, "utf8");
if (original.includes(marker)) {
  console.log("worker.js already patched");
  process.exit(0);
}

// Move generated worker aside; wrangler main stays at .open-next/worker.js
writeFileSync(resolve(root, ".open-next/worker.opennext.js"), original);

const wrapper = `${marker}
export { RateLimiter } from "../src/lib/rateLimiterDO.ts";
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./worker.opennext.js";
import openNext from "./worker.opennext.js";
import { recomputeAllClusters } from "../src/lib/clustering.ts";
import { ingestGovernanceActions } from "../src/lib/ingest.ts";

export default {
  async fetch(request, env, ctx) {
    return openNext.fetch(request, env, ctx);
  },
  async scheduled(_controller, env, _ctx) {
    const network = env.CARDANO_NETWORK === "mainnet" ? "mainnet" : "preprod";
    try {
      const ingest = await ingestGovernanceActions({
        db: env.DB,
        network,
        token: env.KOIOS_API_KEY,
      });
      console.log("[cron] ingest upserted=" + ingest.upserted);
    } catch (err) {
      console.error("[cron] ingest failed", err);
    }
    try {
      const clusters = await recomputeAllClusters(env.DB);
      console.log("[cron] clusters threads=" + clusters.threads + " rows=" + clusters.rows);
    } catch (err) {
      console.error("[cron] clustering failed", err);
    }
  },
};
`;

writeFileSync(workerPath, wrapper);
console.log("Patched .open-next/worker.js with RateLimiter + scheduled handler");
