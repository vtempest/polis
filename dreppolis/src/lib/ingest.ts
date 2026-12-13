import { fetchRecentGovernanceActions, titleForAction } from "./koios";

/** Pull on-chain governance actions into threads (DRepTalk-style cron ingest). */
export async function ingestGovernanceActions(opts: {
  db: D1Database;
  network: "mainnet" | "preprod";
  token?: string;
}): Promise<{ upserted: number }> {
  const actions = await fetchRecentGovernanceActions({
    network: opts.network,
    token: opts.token,
    limit: 100,
  });

  const now = Date.now();
  const stmts = actions.map((a) => {
    const tally = {
      yes: a.yes_votes ?? null,
      no: a.no_votes ?? null,
      abstain: a.abstain_votes ?? null,
    };
    return opts.db
      .prepare(
        "INSERT INTO threads (id, title, created_at, on_chain_tally_json, ingested_at) " +
          "VALUES (?1, ?2, ?3, ?4, ?5) " +
          "ON CONFLICT(id) DO UPDATE SET " +
          "title = excluded.title, " +
          "on_chain_tally_json = excluded.on_chain_tally_json, " +
          "ingested_at = excluded.ingested_at",
      )
      .bind(a.proposal_id, titleForAction(a), now, JSON.stringify(tally), now);
  });

  const CHUNK = 40;
  for (let i = 0; i < stmts.length; i += CHUNK) {
    await opts.db.batch(stmts.slice(i, i + CHUNK));
  }

  return { upserted: actions.length };
}
