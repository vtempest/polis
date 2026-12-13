# DRepPolis

Cardano governance threads with wallet-gated writing and Polis-style agree / disagree / pass clustering — on **Next.js + Cloudflare Workers** (OpenNext).

This is a clean-room merge of:

- **DRepTalk** patterns (Apache-2.0): CIP-8 wallet login, D1 / KV / R2, Durable Object rate limiting, cron ingest from Koios
- **Polis ideas** (not Polis code): statement voting + PCA / k-means opinion maps reimplemented in TypeScript under `src/lib/polis-math.ts` to avoid AGPL copy-in

## Stack

| Piece | Binding / path |
| --- | --- |
| App | Next.js App Router via `@opennextjs/cloudflare` |
| DB | D1 → `DB` |
| Sessions / cache | KV → `CACHE` |
| Assets / Next cache | R2 → `ASSETS_R2`, `NEXT_INC_CACHE_R2_BUCKET` |
| Rate limits | Durable Object `RateLimiter` → `RATE` |
| Cron | `*/10 * * * *` on the app worker (+ optional `worker-cron/`) |

## Local setup

```bash
cd dreppolis
cp .dev.vars.example .dev.vars
npm install

# Create real Cloudflare resources once, then paste ids into wrangler.jsonc:
#   npx wrangler d1 create dreppolis
#   npx wrangler kv namespace create CACHE
#   npx wrangler r2 bucket create dreppolis-assets
#   npx wrangler r2 bucket create dreppolis-next-cache

npm run db:migrate:local
npm run db:seed:local
npm run dev
```

Node `next dev` uses `initOpenNextCloudflareForDev()` so route handlers can reach local bindings.

Preview in workerd:

```bash
npm run preview
```

## Auth & permissions

1. `POST /api/auth/challenge` → nonce payload (D1, single-use)
2. Wallet signs with CIP-30 / CIP-95
3. `POST /api/auth/verify` → CIP-8 verify, role check, HTTP-only session cookie in KV

| Action | Who |
| --- | --- |
| Read | Public |
| Vote | Any signed-in wallet |
| Add statement | `drep` / `spo` / `cc` / `proposer` |

## Clustering

Cron loads votes per thread, builds a dense matrix (missing = `0`), runs `pca2` + silhouette-tuned `kmeans` (2–5 groups), writes `clusters`. UI shows an SVG opinion map and group consensus / divisive statements with an “as of” timestamp.

Minimum thresholds: **7 voters**, **2 statements**.

## Deploy

```bash
# Apply D1 migrations remotely after creating the database
npx wrangler d1 migrations apply dreppolis --remote

npm run deploy
# optional separate math/ingest worker:
npm run deploy:cron
```

Workers Builds: build `npx @opennextjs/cloudflare build`, deploy `npx @opennextjs/cloudflare deploy`.

Use `CARDANO_NETWORK=preprod` in `.dev.vars` / preview.

## License

Apache-2.0 for this app’s code. See `NOTICE` for DRepTalk attribution. Do not copy Polis AGPL sources into this tree.
