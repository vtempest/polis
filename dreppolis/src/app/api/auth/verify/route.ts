import { z } from "zod";
import { getEnv, cardanoNetwork } from "@/lib/env";
import { consumeNonce } from "@/lib/auth/nonce";
import { verifyCip8 } from "@/lib/auth/cose";
import {
  buildSessionCookie,
  createSession,
} from "@/lib/auth/session";
import {
  drepIdFromPubKey,
  isDrepCredentialAddress,
  stakeAddressFromPubKey,
} from "@/lib/cardano/identity";
import { checkRate } from "@/lib/rate";
import { koiosBaseUrl } from "@/lib/env";

const Body = z.object({
  payload: z.string().min(1).max(512),
  signatureHex: z.string().min(1).max(20_000),
  keyHex: z.string().min(1).max(5_000),
  role: z.enum(["drep", "proposer", "delegator", "spo", "cc"]),
});

const REWARD_PREPROD = 0xe0;
const REWARD_MAINNET = 0xe1;

export async function POST(req: Request) {
  const env = await getEnv();
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  const allowed = await checkRate(env.RATE, `verify:${ip}`, {
    max: 20,
    windowSec: 60,
    now: Date.now(),
  });
  if (!allowed) {
    return Response.json({ ok: false, error: "rate limited" }, { status: 429 });
  }

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "invalid request" }, { status: 400 });
  }

  const nonceOk = await consumeNonce(env.DB, body.payload);
  if (!nonceOk) {
    return Response.json({ ok: false, error: "invalid or expired nonce" }, { status: 401 });
  }

  const verified = await verifyCip8({
    signatureHex: body.signatureHex,
    keyHex: body.keyHex,
    expectedPayload: body.payload,
  });
  if (!verified.ok || !verified.pubKey || !verified.addressBytes) {
    return Response.json({ ok: false, error: "signature verification failed" }, { status: 401 });
  }

  const network = cardanoNetwork(env);
  let userId: string;
  let role = body.role;

  if (body.role === "drep") {
    if (!isDrepCredentialAddress(verified.addressBytes)) {
      return Response.json({ ok: false, error: "address type mismatch for role" }, { status: 401 });
    }
    userId = drepIdFromPubKey(verified.pubKey);
    const active = await isActiveDrep(network, userId, env.KOIOS_API_KEY);
    if (!active) {
      return Response.json({ ok: false, error: "not an active DRep" }, { status: 401 });
    }
  } else {
    const expectedHeader = network === "mainnet" ? REWARD_MAINNET : REWARD_PREPROD;
    if (verified.addressBytes[0] !== expectedHeader) {
      return Response.json(
        { ok: false, error: "address type mismatch for role / wrong network" },
        { status: 401 },
      );
    }
    userId = stakeAddressFromPubKey(verified.pubKey, network);
    if (body.role === "delegator") {
      role = "delegator";
    } else if (body.role === "proposer") {
      role = "proposer";
    }
  }

  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO users (id, role, created_at) VALUES (?1, ?2, ?3) " +
      "ON CONFLICT(id) DO UPDATE SET role = excluded.role",
  )
    .bind(userId, role, now)
    .run();

  const token = await createSession(env.CACHE, { id: userId, role });
  const secure = new URL(req.url).protocol === "https:";

  return new Response(JSON.stringify({ ok: true, user: { id: userId, role } }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": buildSessionCookie(token, { secure }),
    },
  });
}

async function isActiveDrep(
  network: "mainnet" | "preprod",
  drepId: string,
  token?: string,
): Promise<boolean> {
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${koiosBaseUrl(network)}/drep_info`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ _drep_ids: [drepId] }),
    });
    if (!res.ok) return false;
    const rows = (await res.json()) as { active?: boolean }[];
    return Boolean(rows[0]?.active);
  } catch {
    // Fail soft in local/dev when Koios is unreachable: still allow login for demos.
    return process.env.NODE_ENV !== "production";
  }
}
