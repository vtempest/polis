"use client";

import { useCallback, useEffect, useState } from "react";
import { blake2b224 } from "@/lib/crypto/blake";
import { bytesToHex, hexToBytes } from "@/lib/crypto/hex";
import { drepCredentialAddress } from "@/lib/cardano/identity";

interface WalletApi {
  getNetworkId?(): Promise<number>;
  getRewardAddresses(): Promise<string[]>;
  signData(addr: string, payloadHex: string): Promise<{ signature: string; key: string }>;
  cip95?: {
    getPubDRepKey(): Promise<string>;
    signData?(addr: string, payloadHex: string): Promise<{ signature: string; key: string }>;
  };
}

type Role = "drep" | "proposer" | "delegator";

declare global {
  interface Window {
    cardano?: Record<string, { enable(): Promise<WalletApi>; name?: string }>;
  }
}

export function WalletLogin({ network = "preprod" }: { network?: "mainnet" | "preprod" }) {
  const [user, setUser] = useState<{ id: string; role: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wallets, setWallets] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        const data = d as { user: { id: string; role: string } | null };
        setUser(data.user);
      })
      .catch(() => undefined);

    const names = Object.keys(window.cardano ?? {});
    setWallets(names);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const login = useCallback(
    async (walletName: string, role: Role) => {
      setBusy(true);
      setError(null);
      try {
        const bridge = window.cardano?.[walletName];
        if (!bridge) throw new Error("wallet not found");
        const api = await bridge.enable();

        if (typeof api.getNetworkId === "function") {
          const id = await api.getNetworkId();
          const expected = network === "mainnet" ? 1 : 0;
          if (id !== expected) {
            throw new Error(`wallet is on the wrong network (expected ${network})`);
          }
        }

        const challengeRes = await fetch("/api/auth/challenge", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
        if (!challengeRes.ok) throw new Error("challenge failed");
        const { payload } = (await challengeRes.json()) as { payload: string };
        const payloadHex = bytesToHex(new TextEncoder().encode(payload));

        let addrCandidates: string[];
        let signData = api.signData.bind(api);

        if (role === "drep") {
          if (!api.cip95) throw new Error("wallet does not support CIP-95");
          const pubKeyHex = await api.cip95.getPubDRepKey();
          const keyHash = blake2b224(hexToBytes(pubKeyHex));
          addrCandidates = [bytesToHex(keyHash), drepCredentialAddress(keyHash, network)];
          if (api.cip95.signData) signData = api.cip95.signData.bind(api.cip95);
        } else {
          const addrs = await api.getRewardAddresses();
          addrCandidates = [addrs[0]];
        }

        let signature = "";
        let key = "";
        let lastErr: unknown;
        for (const addr of addrCandidates) {
          try {
            const signed = await signData(addr, payloadHex);
            signature = signed.signature;
            key = signed.key;
            lastErr = undefined;
            break;
          } catch (err) {
            lastErr = err;
            if ((err as { code?: number })?.code === 3) throw err;
          }
        }
        if (lastErr && !signature) throw lastErr;

        const verifyRes = await fetch("/api/auth/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            payload,
            signatureHex: signature,
            keyHex: key,
            role,
          }),
        });
        const data = (await verifyRes.json()) as {
          ok: boolean;
          user?: { id: string; role: string };
          error?: string;
        };
        if (!verifyRes.ok || !data.ok || !data.user) {
          throw new Error(data.error || "login failed");
        }
        setUser(data.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [network],
  );

  if (user) {
    return (
      <div className="wallet-bar">
        <span className="wallet-id" title={user.id}>
          {user.role}: {shorten(user.id)}
        </span>
        <button type="button" className="btn ghost" onClick={logout}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="wallet-bar">
      {wallets.length === 0 ? (
        <span className="muted">Install a Cardano wallet (Eternl, Lace, …)</span>
      ) : (
        wallets.map((w) => (
          <div key={w} className="wallet-actions">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => login(w, "drep")}
            >
              {w} as DRep
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={busy}
              onClick={() => login(w, "delegator")}
            >
              Vote only
            </button>
          </div>
        ))
      )}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}

function shorten(id: string): string {
  if (id.length <= 18) return id;
  return `${id.slice(0, 10)}…${id.slice(-6)}`;
}
