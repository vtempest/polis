import { describe, expect, it } from "vitest";
import { chooseK, kmeans, pca2, silhouetteScore } from "./polis-math";

describe("pca2", () => {
  it("projects voters into 2D", () => {
    const m = [
      [1, 1, -1],
      [1, 1, -1],
      [-1, -1, 1],
      [-1, -1, 1],
      [1, -1, 0],
      [-1, 1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    const pts = pca2(m, 80);
    expect(pts).toHaveLength(8);
    expect(pts[0]).toHaveLength(2);
    expect(pts.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))).toBe(true);
  });
});

describe("kmeans + silhouette", () => {
  it("separates two obvious blobs", () => {
    const pts = [
      [0, 0],
      [0.1, 0.1],
      [0, 0.2],
      [5, 5],
      [5.1, 5],
      [5, 5.2],
      [4.9, 4.8],
    ];
    const labels = kmeans(pts, 2, 40);
    const left = new Set(labels.slice(0, 3));
    const right = new Set(labels.slice(3));
    expect(left.size).toBe(1);
    expect(right.size).toBe(1);
    expect([...left][0]).not.toBe([...right][0]);
    expect(silhouetteScore(pts, labels)).toBeGreaterThan(0.5);
  });

  it("chooseK returns a sensible k", () => {
    const pts = Array.from({ length: 12 }, (_, i) =>
      i < 6 ? [Math.random() * 0.2, Math.random() * 0.2] : [3 + Math.random() * 0.2, 3 + Math.random() * 0.2],
    );
    const { k, labels } = chooseK(pts, 4);
    expect(k).toBeGreaterThanOrEqual(2);
    expect(labels).toHaveLength(12);
  });
});
