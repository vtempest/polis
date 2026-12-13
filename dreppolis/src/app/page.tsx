import Link from "next/link";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";
export const revalidate = 30;

export default async function HomePage() {
  let threads: { id: string; title: string; created_at: number; ingested_at: number | null }[] =
    [];
  let loadError: string | null = null;

  try {
    const env = await getEnv();
    const { results } = await env.DB.prepare(
      "SELECT id, title, created_at, ingested_at FROM threads ORDER BY created_at DESC LIMIT 50",
    ).all<{ id: string; title: string; created_at: number; ingested_at: number | null }>();
    threads = results ?? [];
  } catch (err) {
    loadError = err instanceof Error ? err.message : "database unavailable";
  }

  return (
    <main>
      <section className="hero">
        <h1>Map Cardano governance opinions</h1>
        <p>
          Each on-chain governance action becomes a thread. Sign in with your wallet to vote.
          Role holders add statements. Clustering runs on a cron and surfaces opinion groups.
        </p>
      </section>

      <section className="panel">
        <h2>Threads</h2>
        {loadError ? (
          <p className="error">
            Could not read D1 ({loadError}). Apply migrations locally with{" "}
            <code>npm run db:migrate:local</code>.
          </p>
        ) : null}
        {threads.length === 0 && !loadError ? (
          <p className="muted">
            No threads yet. Cron ingest will open a thread per governance action from Koios, or
            seed one for local demos.
          </p>
        ) : (
          <div className="thread-list">
            {threads.map((t) => (
              <Link key={t.id} href={`/t/${encodeURIComponent(t.id)}`} className="thread-link">
                <h2>{t.title}</h2>
                <p className="muted">
                  {t.id}
                  {t.ingested_at
                    ? ` · ingested ${new Date(t.ingested_at).toLocaleString()}`
                    : ""}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
