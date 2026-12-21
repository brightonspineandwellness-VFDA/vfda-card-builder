"use client";

import { useState, useTransition } from "react";
import { Button, Notice } from "@/components/ui";
import { kickoffEmailAction } from "@/lib/interview-actions";
import type { KickoffEmail } from "@/lib/kickoff-email";

// Dossier C-4: the doctor's welcome email to their VA, in VFDA's kickoff template with this office's details filled in.
// They download it as a text file, copy it into an email and send it the day they hire. [BRACKETS] are what they fill in then.
export function KickoffEmailPanel({ slug, clinicId, initial }: { slug: string; clinicId?: string; initial: KickoffEmail | null }) {
  const [email, setEmail] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function write() {
    setError(null);
    start(async () => {
      const r = await kickoffEmailAction(slug, clinicId);
      if (r.ok) setEmail(r.data);
      else setError(r.error);
    });
  }
  // A plain-text file they open anywhere and copy from.
  function download() {
    if (!email) return;
    const text = `Subject: ${email.subject}\r\n\r\n${email.body.replace(/\r?\n/g, "\r\n")}\r\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "Welcome email for your VA.txt";
    a.click();
    URL.revokeObjectURL(url);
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
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="hot" onClick={download}>
              Download my welcome email
            </Button>
            <Button variant="ghost" onClick={write} disabled={pending}>
              {pending ? "Rewriting…" : "Rewrite from my answers"}
            </Button>
          </div>
          <p className="text-sm text-muted">Open the file, copy everything, paste it into a new email to your VA and send.</p>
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
