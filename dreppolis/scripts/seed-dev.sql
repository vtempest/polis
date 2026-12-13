INSERT OR REPLACE INTO threads (id, title, created_at, on_chain_tally_json, ingested_at)
VALUES (
  'gov_action_demo_001',
  'Demo: Should treasury fund open-source tooling?',
  1730000000000,
  '{"yes":120,"no":40,"abstain":15}',
  1730000000000
);

INSERT OR REPLACE INTO users (id, role, created_at) VALUES
  ('drep1demo000000000000000000000001', 'drep', 1730000000),
  ('stake_test1demo0000000000000000000002', 'delegator', 1730000000);

INSERT INTO statements (thread_id, author_id, body, moderated, created_at) VALUES
  ('gov_action_demo_001', 'drep1demo000000000000000000000001', 'Open-source tooling should be a standing treasury priority.', 0, 1730000001000),
  ('gov_action_demo_001', 'drep1demo000000000000000000000001', 'Funding should require measurable adoption milestones.', 0, 1730000002000),
  ('gov_action_demo_001', 'drep1demo000000000000000000000001', 'Prefer small recurring grants over large one-off awards.', 0, 1730000003000);
