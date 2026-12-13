import { getCloudflareContext } from "@opennextjs/cloudflare";

export interface CloudflareEnv {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS_R2: R2Bucket;
  NEXT_INC_CACHE_R2_BUCKET?: R2Bucket;
  RATE: DurableObjectNamespace;
  ASSETS: Fetcher;
  CARDANO_NETWORK?: string;
  KOIOS_API_KEY?: string;
}

export async function getEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as CloudflareEnv;
}

export function cardanoNetwork(env: CloudflareEnv): "mainnet" | "preprod" {
  return env.CARDANO_NETWORK === "mainnet" ? "mainnet" : "preprod";
}

export function koiosBaseUrl(network: "mainnet" | "preprod"): string {
  return network === "mainnet"
    ? "https://api.koios.rest/api/v1"
    : "https://preprod.koios.rest/api/v1";
}
