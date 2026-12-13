"use client";

const COLORS = ["#1f6f5b", "#c45c26", "#2b4c7e", "#8b3a62", "#5c6b2f"];

export interface ClusterPoint {
  voterId: string;
  x: number;
  y: number;
  groupId: number;
}

export function OpinionMap({
  points,
  asOf,
}: {
  points: ClusterPoint[];
  asOf: number | null;
}) {
  if (points.length === 0) {
    return (
      <div className="map-empty">
        <p>Opinion map appears after at least 7 voters and 2 statements.</p>
        {asOf ? (
          <p className="muted">Last compute attempt: {new Date(asOf).toLocaleString()}</p>
        ) : null}
      </div>
    );
  }

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = 24;
  const w = 640;
  const h = 400;
  const dx = maxX - minX || 1;
  const dy = maxY - minY || 1;

  const project = (p: ClusterPoint) => ({
    cx: pad + ((p.x - minX) / dx) * (w - pad * 2),
    cy: pad + ((maxY - p.y) / dy) * (h - pad * 2),
  });

  return (
    <div className="opinion-map">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Opinion map">
        <rect x="0" y="0" width={w} height={h} className="map-bg" />
        {points.map((p) => {
          const { cx, cy } = project(p);
          return (
            <circle
              key={p.voterId}
              cx={cx}
              cy={cy}
              r={6}
              fill={COLORS[p.groupId % COLORS.length]}
              opacity={0.85}
            >
              <title>
                {p.voterId} · group {p.groupId}
              </title>
            </circle>
          );
        })}
      </svg>
      {asOf ? (
        <p className="muted as-of">As of {new Date(asOf).toLocaleString()}</p>
      ) : null}
    </div>
  );
}
