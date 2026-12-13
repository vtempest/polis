import { notFound } from "next/navigation";
import { getEnv } from "@/lib/env";
import { VoteButtons } from "@/components/VoteButtons";
import { AddStatement } from "@/components/AddStatement";
import { OpinionMap } from "@/components/OpinionMap";
import { summarizeGroups } from "@/lib/clustering";
import { getSession, parseSessionToken } from "@/lib/auth/session";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";
export const revalidate = 30;

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const env = await getEnv();

  const thread = await env.DB.prepare(
    "SELECT id, title, on_chain_tally_json, ingested_at FROM threads WHERE id = ?1",
  )
    .bind(id)
    .first<{
      id: string;
      title: string;
      on_chain_tally_json: string | null;
      ingested_at: number | null;
    }>();

  if (!thread) notFound();

  const { results: statements } = await env.DB.prepare(
    "SELECT id, body, author_id, created_at FROM statements WHERE thread_id = ?1 AND moderated = 0 ORDER BY id ASC",
  )
    .bind(id)
    .all<{ id: number; body: string; author_id: string; created_at: number }>();

  const { results: clusterPoints } = await env.DB.prepare(
    "SELECT voter_id AS voterId, x, y, group_id AS groupId, computed_at AS computedAt FROM clusters WHERE thread_id = ?1",
  )
    .bind(id)
    .all<{
      voterId: string;
      x: number;
      y: number;
      groupId: number;
      computedAt: number;
    }>();

  const summary = await summarizeGroups(env.DB, id);

  const cookieStore = await cookies();
  const token = parseSessionToken(
    cookieStore
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ") || null,
  );
  const session = token ? await getSession(env.CACHE, token) : null;

  let myVotes = new Map<number, -1 | 0 | 1>();
  if (session) {
    const { results: votes } = await env.DB.prepare(
      "SELECT v.statement_id AS statementId, v.value AS value FROM votes v " +
        "JOIN statements s ON s.id = v.statement_id WHERE s.thread_id = ?1 AND v.voter_id = ?2",
    )
      .bind(id, session.userId)
      .all<{ statementId: number; value: number }>();
    myVotes = new Map(
      (votes ?? []).map((v) => [v.statementId, v.value as -1 | 0 | 1]),
    );
  }

  const tally = thread.on_chain_tally_json
    ? (JSON.parse(thread.on_chain_tally_json) as {
        yes?: number | string | null;
        no?: number | string | null;
        abstain?: number | string | null;
      })
    : null;

  const asOf =
    clusterPoints && clusterPoints.length
      ? Math.max(...clusterPoints.map((p) => p.computedAt))
      : summary.computedAt;

  const stmtBodies = new Map<number, string>(
    (statements ?? []).map((s) => [s.id, s.body]),
  );

  return (
    <main>
      <section className="hero">
        <h1>{thread.title}</h1>
        <p className="muted">{thread.id}</p>
      </section>

      <section className="panel">
        <h2>On-chain tally</h2>
        {tally ? (
          <div className="tally">
            <div>
              <strong>Yes</strong>
              <div>{String(tally.yes ?? "—")}</div>
            </div>
            <div>
              <strong>No</strong>
              <div>{String(tally.no ?? "—")}</div>
            </div>
            <div>
              <strong>Abstain</strong>
              <div>{String(tally.abstain ?? "—")}</div>
            </div>
          </div>
        ) : (
          <p className="muted">No on-chain tally cached yet.</p>
        )}
        {thread.ingested_at ? (
          <p className="muted as-of">
            Ingest as of {new Date(thread.ingested_at).toLocaleString()}
          </p>
        ) : null}
      </section>

      <section className="panel">
        <h2>Opinion map</h2>
        <OpinionMap
          points={(clusterPoints ?? []).map((p) => ({
            voterId: p.voterId,
            x: p.x,
            y: p.y,
            groupId: p.groupId,
          }))}
          asOf={asOf}
        />
      </section>

      {summary.groups.length > 0 ? (
        <section className="panel">
          <h2>Group summary</h2>
          <div className="group-grid">
            {summary.groups.map((g) => (
              <div key={g.groupId}>
                <h3>
                  Group {g.groupId} · {g.size} voters
                </h3>
                <p className="muted">Consensus</p>
                <ul>
                  {g.consensus.length === 0 ? <li className="muted">None yet</li> : null}
                  {g.consensus.map((c) => (
                    <li key={c.statementId}>
                      {stmtBodies.get(c.statementId) ?? `#${c.statementId}`}{" "}
                      <span className="muted">(mean {c.mean.toFixed(2)})</span>
                    </li>
                  ))}
                </ul>
                <p className="muted">Divisive</p>
                <ul>
                  {g.divisive.length === 0 ? <li className="muted">None yet</li> : null}
                  {g.divisive.map((d) => (
                    <li key={d.statementId}>
                      {stmtBodies.get(d.statementId) ?? `#${d.statementId}`}{" "}
                      <span className="muted">(spread {d.spread.toFixed(2)})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="panel">
        <h2>Statements</h2>
        {(statements ?? []).map((s) => (
          <article key={s.id} className="statement">
            <p>{s.body}</p>
            <p className="muted">by {s.author_id}</p>
            <VoteButtons statementId={s.id} initial={myVotes.get(s.id) ?? null} />
          </article>
        ))}
        {(statements ?? []).length === 0 ? (
          <p className="muted">No statements yet. Role holders can add the first one.</p>
        ) : null}
        <AddStatement threadId={id} />
      </section>
    </main>
  );
}
