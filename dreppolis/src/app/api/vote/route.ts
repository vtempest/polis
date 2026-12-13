import { z } from "zod";
import { getEnv } from "@/lib/env";
import { requireSession, SessionError } from "@/lib/auth/session";
import { checkRate } from "@/lib/rate";

const Body = z.object({
  statementId: z.number().int().positive(),
  value: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
});

export async function POST(req: Request) {
  const env = await getEnv();

  let session;
  try {
    session = await requireSession(req, env.CACHE);
  } catch (err) {
    if (err instanceof SessionError) {
      return Response.json({ ok: false, error: err.message }, { status: 401 });
    }
    throw err;
  }

  const allowed = await checkRate(env.RATE, `vote:${session.userId}`, {
    max: 120,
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

  const stmt = await env.DB.prepare(
    "SELECT id FROM statements WHERE id = ?1 AND moderated = 0",
  )
    .bind(body.statementId)
    .first<{ id: number }>();
  if (!stmt) {
    return Response.json({ ok: false, error: "statement not found" }, { status: 404 });
  }

  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO votes (voter_id, statement_id, value, updated_at) VALUES (?1, ?2, ?3, ?4) " +
      "ON CONFLICT(voter_id, statement_id) DO UPDATE SET value = ?3, updated_at = ?4",
  )
    .bind(session.userId, body.statementId, body.value, now)
    .run();

  return Response.json({ ok: true });
}
