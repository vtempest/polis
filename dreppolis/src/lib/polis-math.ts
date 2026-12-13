/**
 * PCA + k-means clustering for opinion maps.
 * Independent TypeScript reimplementation of the Polis-style pipeline
 * (not a port of AGPL Polis source).
 */

export type Matrix = number[][]; // rows = voters, cols = statements, values -1/0/1

/** Power-iteration PCA projecting rows onto the first two principal components. */
export function pca2(m: Matrix, iters = 100): number[][] {
  const n = m.length;
  const d = m[0]?.length ?? 0;
  if (n === 0 || d === 0) return [];

  const mean = Array.from({ length: d }, (_, j) => m.reduce((s, r) => s + r[j], 0) / n);
  const c = m.map((r) => r.map((v, j) => v - mean[j]));
  const axes: number[][] = [];

  for (let k = 0; k < 2; k++) {
    let v = Array.from({ length: d }, () => Math.random() - 0.5);
    for (let it = 0; it < iters; it++) {
      const xv = c.map((r) => r.reduce((s, x, j) => s + x * v[j], 0));
      let nv = Array(d).fill(0) as number[];
      c.forEach((r, i) => r.forEach((x, j) => (nv[j] += x * xv[i])));
      for (const a of axes) {
        const dot = nv.reduce((s, x, j) => s + x * a[j], 0);
        nv = nv.map((x, j) => x - dot * a[j]);
      }
      const norm = Math.hypot(...nv) || 1;
      v = nv.map((x) => x / norm);
    }
    axes.push(v);
  }

  return c.map((r) => axes.map((a) => r.reduce((s, x, j) => s + x * a[j], 0)));
}

/** Lloyd k-means in 2D. Returns a label per point. */
export function kmeans(pts: number[][], k: number, iters = 50): number[] {
  if (pts.length === 0) return [];
  const kk = Math.max(1, Math.min(k, pts.length));
  let cent = pts.slice(0, kk).map((p) => [...p]);
  let labels = new Array(pts.length).fill(0);

  for (let it = 0; it < iters; it++) {
    labels = pts.map((p) => {
      let best = 0;
      let bd = Infinity;
      cent.forEach((c, i) => {
        const dist = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2;
        if (dist < bd) {
          bd = dist;
          best = i;
        }
      });
      return best;
    });
    cent = cent.map((c, i) => {
      const g = pts.filter((_, j) => labels[j] === i);
      return g.length
        ? [
            g.reduce((s, p) => s + p[0], 0) / g.length,
            g.reduce((s, p) => s + p[1], 0) / g.length,
          ]
        : c;
    });
  }
  return labels;
}

/** Mean silhouette score over 2D points (higher is better clustering). */
export function silhouetteScore(pts: number[][], labels: number[]): number {
  const n = pts.length;
  if (n < 2) return 0;
  const groups = new Map<number, number[]>();
  labels.forEach((lab, i) => {
    const list = groups.get(lab) ?? [];
    list.push(i);
    groups.set(lab, list);
  });
  if (groups.size < 2) return 0;

  const dist = (i: number, j: number) =>
    Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);

  let sum = 0;
  for (let i = 0; i < n; i++) {
    const own = groups.get(labels[i])!;
    const a =
      own.length <= 1
        ? 0
        : own.filter((j) => j !== i).reduce((s, j) => s + dist(i, j), 0) / (own.length - 1);

    let b = Infinity;
    for (const [lab, members] of groups) {
      if (lab === labels[i]) continue;
      const mean = members.reduce((s, j) => s + dist(i, j), 0) / members.length;
      if (mean < b) b = mean;
    }
    const denom = Math.max(a, b) || 1;
    sum += (b - a) / denom;
  }
  return sum / n;
}

/** Pick k in [2, maxK] with the best silhouette (requires enough voters). */
export function chooseK(pts: number[][], maxK = 5): { k: number; labels: number[]; score: number } {
  const upper = Math.min(maxK, Math.max(2, pts.length - 1));
  let best = { k: 2, labels: kmeans(pts, 2), score: -Infinity };
  for (let k = 2; k <= upper; k++) {
    const labels = kmeans(pts, k);
    const score = silhouetteScore(pts, labels);
    if (score > best.score) best = { k, labels, score };
  }
  return best;
}

export interface StatementAgreement {
  statementId: number;
  agree: number;
  disagree: number;
  pass: number;
  n: number;
  /** Mean vote in [-1, 1] ignoring pass as zero weight optionally — here pass counts as 0. */
  mean: number;
}

/** Per-group agreement tallies for statements. */
export function groupAgreements(
  votes: { voterId: string; statementId: number; value: number }[],
  voterGroup: Map<string, number>,
): Map<number, Map<number, StatementAgreement>> {
  // groupId -> statementId -> tallies
  const out = new Map<number, Map<number, StatementAgreement>>();
  for (const v of votes) {
    const g = voterGroup.get(v.voterId);
    if (g === undefined) continue;
    let byStmt = out.get(g);
    if (!byStmt) {
      byStmt = new Map();
      out.set(g, byStmt);
    }
    let row = byStmt.get(v.statementId);
    if (!row) {
      row = { statementId: v.statementId, agree: 0, disagree: 0, pass: 0, n: 0, mean: 0 };
      byStmt.set(v.statementId, row);
    }
    row.n += 1;
    if (v.value === 1) row.agree += 1;
    else if (v.value === -1) row.disagree += 1;
    else row.pass += 1;
    row.mean = (row.agree - row.disagree) / row.n;
  }
  return out;
}
