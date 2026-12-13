/**
 * Opaque KV session storage. Adapted from DRepTalk (Apache-2.0).
 */
import { toBase64Url } from "../crypto/base64url";
import { bytesToHex } from "../crypto/hex";

const SESSION_TTL_SEC = 2_592_000; // 30 days
const SESSION_COOKIE_NAME = "dreppolis_session";

export interface SessionRecord {
  userId: string;
  role: string;
  createdAt: number;
  lastSeen: number;
}

export interface SessionUser {
  userId: string;
  role: string;
}

async function sha256hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return bytesToHex(new Uint8Array(digest));
}

function sessKey(keyHash: string): string {
  return `sess:${keyHash}`;
}

export async function createSession(
  kv: KVNamespace,
  user: { id: string; role: string },
  opts?: { now?: number },
): Promise<string> {
  const now = Math.floor(opts?.now ?? Date.now() / 1000);
  const rawBytes = new Uint8Array(32);
  crypto.getRandomValues(rawBytes);
  const token = toBase64Url(rawBytes);
  const keyHash = await sha256hex(token);

  const record: SessionRecord = {
    userId: user.id,
    role: user.role,
    createdAt: now,
    lastSeen: now,
  };

  await kv.put(sessKey(keyHash), JSON.stringify(record), { expirationTtl: SESSION_TTL_SEC });
  return token;
}

export async function getSession(
  kv: KVNamespace,
  token: string,
): Promise<SessionRecord | null> {
  try {
    const keyHash = await sha256hex(token);
    const raw = await kv.get(sessKey(keyHash));
    if (raw === null) return null;
    return JSON.parse(raw) as SessionRecord;
  } catch {
    return null;
  }
}

export async function revokeSession(kv: KVNamespace, token: string): Promise<void> {
  const keyHash = await sha256hex(token);
  await kv.delete(sessKey(keyHash));
}

export function buildSessionCookie(token: string, opts?: { secure?: boolean }): string {
  const secureFlag = opts?.secure !== false ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly${secureFlag}; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SEC}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export function parseSessionToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name.trim() === SESSION_COOKIE_NAME) {
      return valueParts.join("=").trim() || null;
    }
  }
  return null;
}

export async function requireSession(
  req: Request,
  kv: KVNamespace,
): Promise<SessionUser> {
  const token = parseSessionToken(req.headers.get("Cookie"));
  if (!token) throw new SessionError("not signed in");
  const record = await getSession(kv, token);
  if (!record) throw new SessionError("session expired");
  return { userId: record.userId, role: record.role };
}

export class SessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionError";
  }
}

/** Roles that may add statements (writers). Any signed-in wallet may vote. */
export const WRITER_ROLES = new Set(["drep", "spo", "cc", "proposer"]);

export function canAddStatement(role: string): boolean {
  return WRITER_ROLES.has(role);
}
