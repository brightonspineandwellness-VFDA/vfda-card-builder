"use client";

import { useState, useTransition } from "react";
import { Button, Notice } from "@/components/ui";
import { kickoffEmailAction } from "@/lib/interview-actions";
import type { KickoffEmail } from "@/lib/kickoff-email";

// Dossier C-4: the doctor's welcome email to their VA, in VFDA's kickoff template with this office's details filled in.
// Copy it (or open it in their email app) and send it the day they hire. [BRACKETS] are what they fill in then.
export function KickoffEmailPanel({ slug, clinicId, initial }: { slug: string; clinicId?: string; initial: KickoffEmail | null }) {
  const [email, setEmail] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"all" | "body" | null>(null);
  const [pending, start] = useTransition();

  function write() {
    setError(null);
    start(async () => {
      const r = await kickoffEmailAction(slug, clinicId);
      if (r.ok) setEmail(r.data);
      else setError(r.error);
    });
  }
  async function copy(what: "all" | "body") {
    if (!email) return;
    await navigator.clipboard.writeText(what === "all" ? `Subject: ${email.subject}\n\n${email.body}` : email.body);
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  }
  const blanks = email ? [...new Set(email.body.match(/\[[^\]\n]{2,60}\]/g) ?? [])] : [];

  return (
    <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-7">
      <h2>Your welcome email to your VA</h2>
      <p className="text-sm text-muted">
        VFDA&apos;s kickoff email with your office&apos;s details filled in. Send it the day you hire. Fill in anything in [brackets] first, like
        your VA&apos;s name and start date.
      </p>
      {!email ? (
        <Button variant="hot" className="self-start" onClick={write} disabled={pending}>
          {pending ? "Writing your email… (about 30 seconds)" : "Write my welcome email"}
        </Button>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Subject</span>
            <div className="rounded border border-line bg-surface-muted px-3 py-2 text-sm">{email.subject}</div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Email</span>
            <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded border border-line bg-surface-muted px-3 py-2 font-[inherit] text-sm leading-relaxed">{email.body}</pre>
          </div>
          {blanks.length > 0 && (
            <p className="text-sm text-muted">
              Fill in before you send: <strong>{blanks.join(", ")}</strong>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="hot" onClick={() => copy("all")}>
              {copied === "all" ? "Copied ✓" : "Copy email"}
            </Button>
            <Button onClick={() => copy("body")}>{copied === "body" ? "Copied ✓" : "Copy body only"}</Button>
            <a
              className="inline-flex items-center rounded-full border border-line px-4 py-2 text-sm font-semibold no-underline hover:border-line-strong"
              href={`mailto:?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`}
            >
              Open in my email
            </a>
            <Button variant="ghost" onClick={write} disabled={pending}>
              {pending ? "Rewriting…" : "Rewrite from my answers"}
            </Button>
          </div>
        </>
      )}
      {error && (
        <Notice tone="danger" role="alert">
          <p>{error}</p>
        </Notice>
      )}
    </section>
  );
}
