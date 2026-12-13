export interface Ed25519VerifyResult {
  ok: boolean;
  reason?: string;
}

/** Verifies a detached Ed25519 signature of `msg` by `pubKey`. */
export async function verifyEd25519(
  sig: Uint8Array,
  msg: Uint8Array,
  pubKey: Uint8Array,
): Promise<Ed25519VerifyResult> {
  const pubKeyBuf: Uint8Array<ArrayBuffer> = new Uint8Array(pubKey);
  const sigBuf: Uint8Array<ArrayBuffer> = new Uint8Array(sig);
  const msgBuf: Uint8Array<ArrayBuffer> = new Uint8Array(msg);

  try {
    const key = await crypto.subtle.importKey("raw", pubKeyBuf, "Ed25519", false, ["verify"]);
    const valid = await crypto.subtle.verify("Ed25519", key, sigBuf, msgBuf);
    return valid
      ? { ok: true }
      : { ok: false, reason: "Ed25519 signature verification failed (WebCrypto)" };
  } catch (webcryptoErr: unknown) {
    const webcryptoMsg = webcryptoErr instanceof Error ? webcryptoErr.message : String(webcryptoErr);
    try {
      const { ed25519 } = await import("@noble/curves/ed25519.js");
      const valid = ed25519.verify(sig, msg, pubKey);
      return valid
        ? { ok: true }
        : { ok: false, reason: "Ed25519 signature verification failed (@noble/curves fallback)" };
    } catch (nobleErr: unknown) {
      const nobleMsg = nobleErr instanceof Error ? nobleErr.message : String(nobleErr);
      return {
        ok: false,
        reason: `Ed25519 verification unavailable. WebCrypto: ${webcryptoMsg}; noble/curves: ${nobleMsg}`,
      };
    }
  }
}
