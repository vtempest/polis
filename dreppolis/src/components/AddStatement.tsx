"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function AddStatement({ threadId }: { threadId: string }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/statements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId, body }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || "could not add statement");
        return;
      }
      setBody("");
      router.refresh();
    });
  }

  return (
    <form className="add-statement" onSubmit={submit}>
      <label htmlFor="stmt-body">Add a statement</label>
      <textarea
        id="stmt-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={500}
        rows={3}
        placeholder="A short claim others can agree or disagree with"
        required
      />
      <div className="row">
        <button type="submit" className="btn" disabled={pending || !body.trim()}>
          Publish
        </button>
        {error ? <span className="error">{error}</span> : null}
      </div>
      <p className="muted">Only on-chain role holders (DRep, SPO, CC, proposer) may add statements. Any signed-in wallet may vote.</p>
    </form>
  );
}
