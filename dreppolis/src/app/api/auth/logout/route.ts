import { getEnv } from "@/lib/env";
import {
  clearSessionCookie,
  parseSessionToken,
  revokeSession,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  const env = await getEnv();
  const token = parseSessionToken(req.headers.get("Cookie"));
  if (token) {
    try {
      await revokeSession(env.CACHE, token);
    } catch {
      /* ignore */
    }
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": clearSessionCookie(),
    },
  });
}
