/**
 * Single-use nonces in D1 (atomic consume). Adapted from DRepTalk (Apache-2.0).
 */
import { toBase64Url } from "../crypto/base64url";

const NONCE_TTL_SEC = 300;
const PAYLOAD_PREFIX = "dreppolis";

export async function issueNonce(
  db: D1Database,
  opts: { domain: string; now?: number },
): Promise<{ nonce: string; payload: string }> {
  const issuedAt = Math.floor(opts.now ?? Date.now() / 1000);
  const rawBytes = new Uint8Array(32);
  crypto.getRandomValues(rawBytes);
  const nonce = toBase64Url(rawBytes);
  const payload = `${PAYLOAD_PREFIX}:${opts.domain}:${nonce}:${issuedAt}`;
  const expiresAt = issuedAt + NONCE_TTL_SEC;

  await db.batch([
    db.prepare("DELETE FROM auth_nonces WHERE expires_at <= ?1").bind(issuedAt),
    db
      .prepare("INSERT INTO auth_nonces (nonce, payload, expires_at) VALUES (?1, ?2, ?3)")
      .bind(nonce, payload, expiresAt),
  ]);

  return { nonce, payload };
}

export async function consumeNonce(
  db: D1Database,
  payload: string,
  opts?: { now?: number; maxAgeSec?: number },
): Promise<boolean> {
  try {
    const maxAge = opts?.maxAgeSec ?? NONCE_TTL_SEC;
    const now = Math.floor(opts?.now ?? Date.now() / 1000);

    const [prefix, ...rest] = payload.split(":");
    if (prefix !== PAYLOAD_PREFIX) return false;
    if (rest.length < 3) return false;

    const issuedAtStr = rest[rest.length - 1];
    const nonce = rest[rest.length - 2];

    if (!/^\d{1,15}$/.test(issuedAtStr)) return false;
    const issuedAt = parseInt(issuedAtStr, 10);
    if (!Number.isFinite(issuedAt)) return false;
    if (issuedAt > now) return false;
    if (now - issuedAt > maxAge) return false;

    const row = await db
      .prepare("DELETE FROM auth_nonces WHERE nonce = ?1 AND payload = ?2 RETURNING nonce")
      .bind(nonce, payload)
      .first<{ nonce: string }>();
    return row !== null;
  } catch {
    return false;
  }
}
