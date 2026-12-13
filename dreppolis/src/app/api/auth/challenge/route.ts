import { getEnv } from "@/lib/env";
import { issueNonce } from "@/lib/auth/nonce";
import { checkRate } from "@/lib/rate";

export async function POST(req: Request) {
  const env = await getEnv();
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  const allowed = await checkRate(env.RATE, `challenge:${ip}`, {
    max: 30,
    windowSec: 60,
    now: Date.now(),
  });
  if (!allowed) {
    return Response.json({ error: "rate limited" }, { status: 429 });
  }

  const host = new URL(req.url).host;
  const { payload } = await issueNonce(env.DB, { domain: host });
  return Response.json({ payload });
}
