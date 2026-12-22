"use client";

// Mission 02 self-check: the doctor ticks each item of the step's sign-off list. All ticked = step done.

import { useState, useTransition } from "react";
import { Button, Notice } from "@/components/ui";
import { selfCheckAction } from "@/lib/proof-actions";

export function SelfCheckForm({ stepKey, clinicId, items, back }: { stepKey: string; clinicId?: string; items: string[]; back: string }) {
  const [ticked, setTicked] = useState<number[]>([]);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const all = ticked.length === items.length;

  if (done)
    return (
      <Notice tone="success" title="Step complete">
        <p>The next step is open.</p>
        <p className="mt-2">
          <a href={back} className="font-medium text-primary underline">
            Back to Mission 02
          </a>
        </p>
      </Notice>
    );

  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-6">
      <ul className="flex flex-col gap-3">
        {items.map((item, i) => (
          <li key={i}>
            <label className="flex cursor-pointer items-start gap-3 leading-snug">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                checked={ticked.includes(i)}
                onChange={(e) => setTicked((t) => (e.target.checked ? [...t, i] : t.filter((x) => x !== i)))}
              />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
      {error && (
        <Notice tone="danger" role="alert">
          <p>{error}</p>
        </Notice>
      )}
      <div className="flex flex-col gap-1.5">
        <Button
          variant="hot"
          className={`self-start${all && !pending ? " pulse-cta" : ""}`}
          disabled={!all || pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await selfCheckAction(stepKey, clinicId, ticked);
              if (r.ok) setDone(true);
              else setError(r.error);
            })
          }
        >
          {pending ? "Saving…" : "Done: open the next step"}
        </Button>
        {!all && (
          <span className="text-sm text-muted">
            {items.length - ticked.length} of {items.length} still to tick. Something not done yet? Finish it with your setup PDF, then come back and tick it.
          </span>
        )}
      </div>
    </div>
  );
}
