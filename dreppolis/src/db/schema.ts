import { sqliteTable, text, integer, real, primaryKey, index } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(), // stake or DRep id
  role: text("role").notNull(), // drep | spo | cc | proposer | delegator
  createdAt: integer("created_at").notNull(),
});

export const threads = sqliteTable("threads", {
  id: text("id").primaryKey(), // governance action id
  title: text("title").notNull(),
  createdAt: integer("created_at").notNull(),
  // Cached on-chain tally snapshot (JSON) written by cron ingest
  onChainTallyJson: text("on_chain_tally_json"),
  ingestedAt: integer("ingested_at"),
});

export const statements = sqliteTable(
  "statements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    threadId: text("thread_id").notNull(),
    authorId: text("author_id").notNull(),
    body: text("body").notNull(),
    moderated: integer("moderated").default(0),
    createdAt: integer("created_at").notNull(),
  },
  (t) => ({
    threadIdx: index("statements_thread_idx").on(t.threadId),
  }),
);

export const votes = sqliteTable(
  "votes",
  {
    voterId: text("voter_id").notNull(),
    statementId: integer("statement_id").notNull(),
    value: integer("value").notNull(), // -1 disagree, 0 pass, 1 agree
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.voterId, t.statementId] }),
  }),
);

export const clusters = sqliteTable(
  "clusters",
  {
    threadId: text("thread_id").notNull(),
    voterId: text("voter_id").notNull(),
    x: real("x"),
    y: real("y"),
    groupId: integer("group_id"),
    computedAt: integer("computed_at"),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.threadId, t.voterId] }),
  }),
);

export const authNonces = sqliteTable("auth_nonces", {
  nonce: text("nonce").primaryKey(),
  payload: text("payload").notNull(),
  expiresAt: integer("expires_at").notNull(),
});
