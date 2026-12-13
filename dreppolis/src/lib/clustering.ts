import { chooseK, pca2, groupAgreements } from "./polis-math";

const MIN_VOTERS = 7;
const MIN_STATEMENTS = 2;

export interface ClusterRow {
  threadId: string;
  voterId: string;
  x: number;
  y: number;
  groupId: number;
  computedAt: number;
}

/** Recompute clusters for every thread with enough votes. Returns rows written. */
export async function recomputeAllClusters(db: D1Database): Promise<{
  threads: number;
  rows: number;
}> {
  const { results: threads } = await db
    .prepare("SELECT DISTINCT s.thread_id AS id FROM statements s")
    .all<{ id: string }>();

  let written = 0;
  let touched = 0;

  for (const t of threads ?? []) {
    const n = await recomputeThreadClusters(db, t.id);
    if (n > 0) {
      touched += 1;
      written += n;
    }
  }

  return { threads: touched, rows: written };
}

export async function recomputeThreadClusters(
  db: D1Database,
  threadId: string,
): Promise<number> {
  const { results: rows } = await db
    .prepare(
      "SELECT v.voter_id AS voterId, v.statement_id AS statementId, v.value AS value " +
        "FROM votes v JOIN statements s ON s.id = v.statement_id WHERE s.thread_id = ?1",
    )
    .bind(threadId)
    .all<{ voterId: string; statementId: number; value: number }>();

  const voteRows = rows ?? [];
  const voters = [...new Set(voteRows.map((r) => r.voterId))];
  const stmts = [...new Set(voteRows.map((r) => r.statementId))];
  if (voters.length < MIN_VOTERS || stmts.length < MIN_STATEMENTS) return 0;

  const idx = new Map(stmts.map((s, i) => [s, i]));
  const vi = new Map(voters.map((v, i) => [v, i]));
  const m = voters.map(() => Array(stmts.length).fill(0));
  voteRows.forEach((r) => {
    m[vi.get(r.voterId)!][idx.get(r.statementId)!] = r.value;
  });

  const pts = pca2(m);
  const { labels } = chooseK(pts, Math.min(5, voters.length));
  const now = Date.now();

  const stmtsBatch = voters.map((v, i) =>
    db
      .prepare(
        "INSERT OR REPLACE INTO clusters (thread_id, voter_id, x, y, group_id, computed_at) " +
          "VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
      )
      .bind(threadId, v, pts[i][0], pts[i][1], labels[i], now),
  );

  // D1 batch limit is generous; chunk just in case.
  const CHUNK = 50;
  for (let i = 0; i < stmtsBatch.length; i += CHUNK) {
    await db.batch(stmtsBatch.slice(i, i + CHUNK));
  }

  return voters.length;
}

export async function summarizeGroups(
  db: D1Database,
  threadId: string,
): Promise<{
  computedAt: number | null;
  groups: {
    groupId: number;
    size: number;
    consensus: { statementId: number; mean: number; n: number }[];
    divisive: { statementId: number; spread: number }[];
  }[];
}> {
  const { results: clusterRows } = await db
    .prepare(
      "SELECT voter_id AS voterId, group_id AS groupId, computed_at AS computedAt " +
        "FROM clusters WHERE thread_id = ?1",
    )
    .bind(threadId)
    .all<{ voterId: string; groupId: number; computedAt: number }>();

  const clusters = clusterRows ?? [];
  if (clusters.length === 0) {
    return { computedAt: null, groups: [] };
  }

  const voterGroup = new Map<string, number>(
    clusters.map((c) => [c.voterId, c.groupId] as const),
  );
  const computedAt = Math.max(...clusters.map((c) => c.computedAt));

  const { results: votes } = await db
    .prepare(
      "SELECT v.voter_id AS voterId, v.statement_id AS statementId, v.value AS value " +
        "FROM votes v JOIN statements s ON s.id = v.statement_id WHERE s.thread_id = ?1",
    )
    .bind(threadId)
    .all<{ voterId: string; statementId: number; value: number }>();

  const voteList = votes ?? [];
  const byGroup = groupAgreements(voteList, voterGroup);
  const groups = [...byGroup.entries()].map(([groupId, stmtMap]) => {
    const tallies = [...stmtMap.values()];
    const size = clusters.filter((c) => c.groupId === groupId).length;
    const consensus = tallies
      .filter((t) => t.n >= 3 && Math.abs(t.mean) >= 0.6)
      .sort((a, b) => Math.abs(b.mean) - Math.abs(a.mean))
      .slice(0, 5)
      .map((t) => ({ statementId: t.statementId, mean: t.mean, n: t.n }));

    // Divisive relative to other groups: high absolute mean difference across groups
    const divisive = tallies
      .map((t) => {
        const means = [...byGroup.values()]
          .map((m) => m.get(t.statementId)?.mean)
          .filter((x): x is number => typeof x === "number");
        const spread = means.length ? Math.max(...means) - Math.min(...means) : 0;
        return { statementId: t.statementId, spread };
      })
      .filter((d) => d.spread >= 0.8)
      .sort((a, b) => b.spread - a.spread)
      .slice(0, 5);

    return { groupId, size, consensus, divisive };
  });

  return { computedAt, groups };
}
