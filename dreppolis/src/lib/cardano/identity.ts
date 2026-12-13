import { blake2b224 } from "../crypto/blake";
import { encodeBech32 } from "../crypto/bech32";
import { bytesEqual } from "../crypto/bytes";
import { bytesToHex } from "../crypto/hex";

export const DREP_KEY_HEADER = 0x22;
const REWARD_TESTNET_HEADER = 0xe0;
const REWARD_MAINNET_HEADER = 0xe1;
const ENTERPRISE_TESTNET_HEADER = 0x60;
const ENTERPRISE_MAINNET_HEADER = 0x61;

export function drepIdFromKeyHash(keyHash: Uint8Array): string {
  const payload = new Uint8Array(29);
  payload[0] = DREP_KEY_HEADER;
  payload.set(keyHash, 1);
  return encodeBech32("drep", payload);
}

export function drepIdFromPubKey(pubKey: Uint8Array): string {
  return drepIdFromKeyHash(blake2b224(pubKey));
}

export function stakeAddressFromPubKey(
  pubKey: Uint8Array,
  network: "mainnet" | "preprod",
): string {
  const keyHash = blake2b224(pubKey);
  const header = network === "mainnet" ? REWARD_MAINNET_HEADER : REWARD_TESTNET_HEADER;
  const prefix = network === "mainnet" ? "stake" : "stake_test";
  const payload = new Uint8Array(29);
  payload[0] = header;
  payload.set(keyHash, 1);
  return encodeBech32(prefix, payload);
}

export function drepCredentialAddress(
  keyHash: Uint8Array,
  network: "mainnet" | "preprod",
): string {
  const payload = new Uint8Array(29);
  payload[0] = network === "mainnet" ? ENTERPRISE_MAINNET_HEADER : ENTERPRISE_TESTNET_HEADER;
  payload.set(keyHash, 1);
  return bytesToHex(payload);
}

export function keyHashMatchesAddress(pubKey: Uint8Array, addressBytes: Uint8Array): boolean {
  const keyHash = blake2b224(pubKey);

  if (addressBytes.length === 28) {
    return bytesEqual(keyHash, addressBytes);
  }

  if (addressBytes.length === 29) {
    return bytesEqual(keyHash, addressBytes.slice(1, 29));
  }

  if (addressBytes.length === 57) {
    const headerType = addressBytes[0] >> 4;
    switch (headerType) {
      case 0x00:
        return (
          bytesEqual(keyHash, addressBytes.slice(1, 29)) ||
          bytesEqual(keyHash, addressBytes.slice(29, 57))
        );
      case 0x01:
        return bytesEqual(keyHash, addressBytes.slice(29, 57));
      case 0x02:
        return bytesEqual(keyHash, addressBytes.slice(1, 29));
      default:
        return false;
    }
  }

  return false;
}

export function isDrepCredentialAddress(addressBytes: Uint8Array): boolean {
  if (addressBytes.length === 28) return true;
  if (addressBytes.length === 29) return addressBytes[0] >> 4 === 0b0110;
  return false;
}
