import { getEnv } from "@/lib/env";
import { getSession, parseSessionToken } from "@/lib/auth/session";

export async function GET(req: Request) {
  const env = await getEnv();
  const token = parseSessionToken(req.headers.get("Cookie"));
  if (!token) return Response.json({ user: null });
  const session = await getSession(env.CACHE, token);
  if (!session) return Response.json({ user: null });
  return Response.json({
    user: { id: session.userId, role: session.role },
  });
}
