"use client";

import { useState, useTransition } from "react";

export function VoteButtons({
  statementId,
  initial,
}: {
  statementId: number;
  initial?: -1 | 0 | 1 | null;
}) {
  const [value, setValue] = useState<-1 | 0 | 1 | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function vote(next: -1 | 0 | 1) {
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ statementId, value: next }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || "vote failed");
        return;
      }
      setValue(next);
    });
  }

  return (
    <div className="vote-row">
      <button
        type="button"
        className={`vote agree ${value === 1 ? "active" : ""}`}
        disabled={pending}
        onClick={() => vote(1)}
      >
        Agree
      </button>
      <button
        type="button"
        className={`vote pass ${value === 0 ? "active" : ""}`}
        disabled={pending}
        onClick={() => vote(0)}
      >
        Pass
      </button>
      <button
        type="button"
        className={`vote disagree ${value === -1 ? "active" : ""}`}
        disabled={pending}
        onClick={() => vote(-1)}
      >
        Disagree
      </button>
      {error ? <span className="error">{error}</span> : null}
    </div>
  );
}
