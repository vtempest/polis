import { z } from "zod";
import { getEnv } from "@/lib/env";
import {
  canAddStatement,
  requireSession,
  SessionError,
} from "@/lib/auth/session";
import { checkRate } from "@/lib/rate";

const Body = z.object({
  threadId: z.string().min(1).max(200),
  body: z.string().min(1).max(500).trim(),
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

  if (!canAddStatement(session.role)) {
    return Response.json(
      { ok: false, error: "only role holders may add statements" },
      { status: 403 },
    );
  }

  const allowed = await checkRate(env.RATE, `statement:${session.userId}`, {
    max: 20,
    windowSec: 3600,
    now: Date.now(),
  });
  if (!allowed) {
    return Response.json({ ok: false, error: "rate limited" }, { status: 429 });
  }

  let parsed: z.infer<typeof Body>;
  try {
    parsed = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "invalid request" }, { status: 400 });
  }

  const thread = await env.DB.prepare("SELECT id FROM threads WHERE id = ?1")
    .bind(parsed.threadId)
    .first<{ id: string }>();
  if (!thread) {
    return Response.json({ ok: false, error: "thread not found" }, { status: 404 });
  }

  const now = Date.now();
  const result = await env.DB.prepare(
    "INSERT INTO statements (thread_id, author_id, body, moderated, created_at) VALUES (?1, ?2, ?3, 0, ?4) RETURNING id",
  )
    .bind(parsed.threadId, session.userId, parsed.body, now)
    .first<{ id: number }>();

  return Response.json({ ok: true, id: result?.id });
}
