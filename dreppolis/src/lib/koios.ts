import { koiosBaseUrl } from "./env";

export interface GovActionRow {
  proposal_id: string;
  proposal_type?: string;
  meta_json?: { title?: string; abstract?: string } | null;
  meta_url?: string | null;
  ratified_epoch?: number | null;
  enacted_epoch?: number | null;
  dropped_epoch?: number | null;
  expired_epoch?: number | null;
  yes_votes?: number | string | null;
  no_votes?: number | string | null;
  abstain_votes?: number | string | null;
}

export async function fetchRecentGovernanceActions(opts: {
  network: "mainnet" | "preprod";
  token?: string;
  limit?: number;
}): Promise<GovActionRow[]> {
  const base = koiosBaseUrl(opts.network);
  const limit = opts.limit ?? 50;
  const headers: Record<string, string> = { accept: "application/json" };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const res = await fetch(`${base}/proposal_list?limit=${limit}`, {
    headers,
  });
  if (!res.ok) {
    throw new Error(`Koios proposal_list failed: HTTP ${res.status}`);
  }
  return (await res.json()) as GovActionRow[];
}

export function titleForAction(row: GovActionRow): string {
  const metaTitle = row.meta_json?.title?.trim();
  if (metaTitle) return metaTitle;
  const type = row.proposal_type ?? "governance action";
  return `${type}: ${row.proposal_id.slice(0, 16)}…`;
}
