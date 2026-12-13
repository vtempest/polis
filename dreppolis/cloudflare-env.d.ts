/// <reference types="@cloudflare/workers-types" />

interface CloudflareEnv {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS_R2: R2Bucket;
  NEXT_INC_CACHE_R2_BUCKET?: R2Bucket;
  RATE: DurableObjectNamespace;
  ASSETS: Fetcher;
  WORKER_SELF_REFERENCE?: Fetcher;
  CARDANO_NETWORK?: string;
  KOIOS_API_KEY?: string;
}
