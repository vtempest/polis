/**
 * CIP-8 / CIP-30 signData signature verifier.
 * Adapted from DRepTalk (Apache-2.0) — see NOTICE.
 */
import { decode, encode } from "cborg";
import { blake2b224, blake2b256 } from "../crypto/blake";
import { hexToBytes } from "../crypto/hex";
import { bytesEqual } from "../crypto/bytes";
import { verifyEd25519 } from "../crypto/ed25519";
import { keyHashMatchesAddress } from "../cardano/identity";

export interface Cip8VerifyResult extends CoseSign1VerifyResult {
  pubKey?: Uint8Array;
}

const ALG_EDDSA = -8;
const KTY_OKP = 1;
const CRV_ED25519 = 6;

export interface CoseSign1VerifyResult {
  ok: boolean;
  reason?: string;
  addressBytes?: Uint8Array;
}

export async function verifyCoseSign1(input: {
  signatureHex: string;
  publicKey: Uint8Array;
  expectedPayloadBytes: Uint8Array;
  allowHashed?: boolean;
}): Promise<CoseSign1VerifyResult> {
  try {
    return await verifyCoseSign1Internal(input);
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, reason: `internal error: ${reason}` };
  }
}

async function verifyCoseSign1Internal(input: {
  signatureHex: string;
  publicKey: Uint8Array;
  expectedPayloadBytes: Uint8Array;
  allowHashed?: boolean;
}): Promise<CoseSign1VerifyResult> {
  const { signatureHex, publicKey, expectedPayloadBytes, allowHashed = false } = input;

  if (publicKey.length !== 32) {
    return { ok: false, reason: `publicKey must be 32 bytes, got ${publicKey.length}` };
  }

  let sigBytes: Uint8Array;
  try {
    sigBytes = hexToBytes(signatureHex);
  } catch {
    return { ok: false, reason: "signatureHex is not valid hex" };
  }
  if (sigBytes.length === 0) {
    return { ok: false, reason: "signatureHex is empty" };
  }

  let coseSign1: unknown;
  try {
    coseSign1 = decode(sigBytes, { useMaps: true });
  } catch (err: unknown) {
    return {
      ok: false,
      reason: `COSE_Sign1 CBOR decode failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!Array.isArray(coseSign1) || coseSign1.length !== 4) {
    return {
      ok: false,
      reason: `COSE_Sign1 must be a 4-element array, got ${Array.isArray(coseSign1) ? coseSign1.length : typeof coseSign1}`,
    };
  }

  const [protectedBstr, unprotectedHeader, payloadBstr, sigBstr] = coseSign1;

  if (!(protectedBstr instanceof Uint8Array)) {
    return { ok: false, reason: "COSE_Sign1[0] (protected) must be a bstr" };
  }
  if (payloadBstr !== null && !(payloadBstr instanceof Uint8Array)) {
    return { ok: false, reason: "COSE_Sign1[2] (payload) must be a bstr or null" };
  }
  if (!(sigBstr instanceof Uint8Array)) {
    return { ok: false, reason: "COSE_Sign1[3] (signature) must be a bstr" };
  }
  if (payloadBstr === null) {
    return { ok: false, reason: "detached payload not supported" };
  }

  let protectedHeader: unknown;
  try {
    protectedHeader = decode(protectedBstr, { useMaps: true });
  } catch (err: unknown) {
    return {
      ok: false,
      reason: `protected header CBOR decode failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!(protectedHeader instanceof Map)) {
    return { ok: false, reason: "protected header must be a CBOR map" };
  }

  const protectedAlg = protectedHeader.get(1);
  if (protectedAlg !== ALG_EDDSA) {
    return { ok: false, reason: `protected header alg must be EdDSA (-8), got ${protectedAlg}` };
  }

  const addressBytes = protectedHeader.get("address");
  if (!(addressBytes instanceof Uint8Array)) {
    return { ok: false, reason: 'protected header missing or invalid "address" field' };
  }

  let hashed = false;
  if (unprotectedHeader instanceof Map) {
    const hashedFlag = unprotectedHeader.get("hashed");
    if (typeof hashedFlag === "boolean") hashed = hashedFlag;
  } else if (typeof unprotectedHeader === "object" && unprotectedHeader !== null) {
    const hashedFlag = (unprotectedHeader as Record<string, unknown>).hashed;
    if (typeof hashedFlag === "boolean") hashed = hashedFlag;
  }

  if (hashed && !allowHashed) {
    return { ok: false, reason: "hashed=true not supported for this verification path" };
  }

  if (!hashed) {
    if (!bytesEqual(payloadBstr, expectedPayloadBytes)) {
      return { ok: false, reason: "payload does not match expected payload" };
    }
  } else {
    const hashedPayload224 = blake2b224(expectedPayloadBytes);
    const hashedPayload256 = blake2b256(expectedPayloadBytes);
    if (
      !bytesEqual(payloadBstr, hashedPayload224) &&
      !bytesEqual(payloadBstr, hashedPayload256)
    ) {
      return {
        ok: false,
        reason: "hashed payload does not match expected payload (tried Blake2b-224 and Blake2b-256)",
      };
    }
  }

  const sigStructure = ["Signature1", protectedBstr, new Uint8Array(0), payloadBstr];
  const toBeSigned = encode(sigStructure);

  const sigValid = await verifyEd25519(sigBstr, toBeSigned, publicKey);
  if (!sigValid.ok) {
    return { ok: false, reason: sigValid.reason };
  }

  return { ok: true, addressBytes };
}

export function decodeCoseKeyPubKey(
  keyHex: string,
): { ok: true; pubKey: Uint8Array } | { ok: false; reason: string } {
  let keyBytes: Uint8Array;
  try {
    keyBytes = hexToBytes(keyHex);
  } catch {
    return { ok: false, reason: "keyHex is not valid hex" };
  }

  let coseKey: unknown;
  try {
    coseKey = decode(keyBytes, { useMaps: true });
  } catch (err: unknown) {
    return {
      ok: false,
      reason: `COSE_Key CBOR decode failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!(coseKey instanceof Map)) {
    return { ok: false, reason: "COSE_Key must be a CBOR map" };
  }

  const kty = coseKey.get(1);
  const alg = coseKey.get(3);
  const crv = coseKey.get(-1);
  const pubKey = coseKey.get(-2);

  if (kty !== KTY_OKP) return { ok: false, reason: `COSE_Key kty must be OKP (1), got ${kty}` };
  if (alg !== ALG_EDDSA) return { ok: false, reason: `COSE_Key alg must be EdDSA (-8), got ${alg}` };
  if (crv !== CRV_ED25519) {
    return { ok: false, reason: `COSE_Key crv must be Ed25519 (6), got ${crv}` };
  }
  if (!(pubKey instanceof Uint8Array) || pubKey.length !== 32) {
    return {
      ok: false,
      reason: `COSE_Key x (-2) must be a 32-byte bstr, got ${pubKey instanceof Uint8Array ? `${pubKey.length} bytes` : typeof pubKey}`,
    };
  }

  return { ok: true, pubKey };
}

export async function verifyCip8(input: {
  signatureHex: string;
  keyHex: string;
  expectedPayload: string;
}): Promise<Cip8VerifyResult> {
  try {
    const decoded = decodeCoseKeyPubKey(input.keyHex);
    if (!decoded.ok) return { ok: false, reason: decoded.reason };

    const res = await verifyCoseSign1({
      signatureHex: input.signatureHex,
      publicKey: decoded.pubKey,
      expectedPayloadBytes: new TextEncoder().encode(input.expectedPayload),
      allowHashed: true,
    });
    if (!res.ok || !res.addressBytes) return { ok: false, reason: res.reason };

    if (!keyHashMatchesAddress(decoded.pubKey, res.addressBytes)) {
      return { ok: false, reason: "pubkey hash does not match address in protected header" };
    }

    return { ok: true, pubKey: decoded.pubKey, addressBytes: res.addressBytes };
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, reason: `internal error: ${reason}` };
  }
}
