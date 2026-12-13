/**
 * Standalone cron worker (optional): ingest governance actions + recompute clusters.
 * The main app worker also runs the same jobs via triggers.crons; deploy this
 * separately if you prefer isolating CPU-heavy math from SSR.
 */
import { pca2, kmeans } from "../../src/lib/polis-math";
import { ingestGovernanceActions } from "../../src/lib/ingest";

interface Env {
  DB: D1Database;
  CARDANO_NETWORK?: string;
  KOIOS_API_KEY?: string;
}

const MIN_VOTERS = 7;

export default {
  async scheduled(_e: ScheduledController, env: Env) {
    const network = env.CARDANO_NETWORK === "mainnet" ? "mainnet" : "preprod";
    try {
      await ingestGovernanceActions({
        db: env.DB,
        network,
        token: env.KOIOS_API_KEY,
      });
    } catch (err) {
      console.error("[worker-cron] ingest failed", err);
    }

    const { results: threads } = await env.DB.prepare(
      "SELECT DISTINCT s.thread_id AS id FROM statements s",
    ).all<{ id: string }>();

    for (const t of threads ?? []) {
      const { results: rows } = await env.DB.prepare(
        "SELECT v.voter_id AS voter_id, v.statement_id AS statement_id, v.value AS value FROM votes v " +
          "JOIN statements s ON s.id = v.statement_id WHERE s.thread_id = ?1",
      )
        .bind(t.id)
        .all<{ voter_id: string; statement_id: number; value: number }>();

      const voteRows = rows ?? [];
      const voters = [...new Set(voteRows.map((r) => r.voter_id))];
      const stmts = [...new Set(voteRows.map((r) => r.statement_id))];
      if (voters.length < MIN_VOTERS || stmts.length < 2) continue;

      const idx = new Map(stmts.map((s, i) => [s, i]));
      const vi = new Map(voters.map((v, i) => [v, i]));
      const m = voters.map(() => Array(stmts.length).fill(0));
      voteRows.forEach((r) => {
        m[vi.get(r.voter_id)!][idx.get(r.statement_id)!] = r.value;
      });

      const pts = pca2(m);
      const labels = kmeans(pts, Math.min(3, voters.length));
      const now = Date.now();

      await env.DB.batch(
        voters.map((v, i) =>
          env.DB.prepare(
            "INSERT OR REPLACE INTO clusters (thread_id, voter_id, x, y, group_id, computed_at) VALUES (?1,?2,?3,?4,?5,?6)",
          ).bind(t.id, v, pts[i][0], pts[i][1], labels[i], now),
        ),
      );
    }
  },

  async fetch(): Promise<Response> {
    return new Response("dreppolis-cron: scheduled only\n", {
      headers: { "content-type": "text/plain" },
    });
  },
};
