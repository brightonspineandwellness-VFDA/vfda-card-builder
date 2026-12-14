"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { RichText } from "@/components/rich-text";
import { buttonClass, Notice } from "@/components/ui";
import type { Section } from "@/lib/builders";
import { sendMessage, uploadDoc, type ChatState } from "@/lib/interview-actions";

const ACCEPT = ".docx,.pdf,.txt,.md";

export function Chat({
  slug,
  clinicId,
  home,
  welcome,
  doctorName,
  sections,
  initial,
  cardHref,
  hasCard,
}: {
  slug: string;
  clinicId?: string;
  home: string;
  welcome: string;
  doctorName: string;
  sections: Section[];
  initial: ChatState;
  cardHref: string;
  hasCard: boolean;
}) {
  const [state, setState] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [waiting, setWaiting] = useState<"reply" | "upload" | null>(null);
  // Once every section is done the interview has ended: the box is replaced by the next step.
  const [addingMore, setAddingMore] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [state.messages.length, waiting]);

  const doneCount = sections.filter((s) => state.sectionsDone.includes(s.key)).length;
  const current = sections.find((s) => !state.sectionsDone.includes(s.key));

  function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || pending) return;
    setError(null);
    // Show the answer right away; the server saves it with the reply.
    setState((s) => ({ ...s, messages: [...s.messages, { role: "user", text, at: new Date().toISOString() }] }));
    setDraft("");
    setWaiting("reply");
    start(async () => {
      const r = await sendMessage(slug, text, clinicId);
      setWaiting(null);
      if (r.ok) setState(r.data);
      else {
        setError(r.error);
        setDraft(text);
        setState((s) => ({ ...s, messages: s.messages.slice(0, -1) }));
      }
    });
  }

  function upload(file: File | undefined) {
    if (!file || pending) return;
    setError(null);
    const form = new FormData();
    form.set("file", file);
    setWaiting("upload");
    start(async () => {
      const r = await uploadDoc(slug, form, clinicId);
      setWaiting(null);
      if (fileRef.current) fileRef.current.value = "";
      if (r.ok) setState(r.data);
      else setError(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <section aria-label="Interview" className="flex min-w-0 flex-1 flex-col rounded-[var(--radius-card)] border border-line bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
        <div className="flex max-h-[68vh] min-h-[420px] flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
          <div className="rounded-[var(--radius-card)] border border-success/40 bg-success-soft px-4 py-4 sm:px-5">
            <p className="text-lg font-semibold">Welcome, {doctorName}.</p>
            <RichText text={welcome} className="mt-1.5 text-[0.9375rem]" />
          </div>
          {state.messages.map((m, n) => (
            <div key={n} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div
                className={
                  m.role === "user"
                    ? "max-w-[85%] rounded-xl bg-primary px-3.5 py-2.5 text-[0.9375rem] text-primary-fg"
                    : `max-w-[85%] rounded-xl border px-3.5 py-2.5 text-[0.9375rem] ${m.kind === "redirect" ? "border-warning/50 bg-warning-soft" : "border-line bg-surface-muted"}`
                }
              >
                <RichText text={m.text} />
              </div>
            </div>
          ))}
          {waiting && (
            <p className="text-sm text-muted" role="status">
              {waiting === "upload" ? "Reading your document… this can take up to a minute." : "Thinking…"}
            </p>
          )}
          <div ref={bottom} />
        </div>
        <div className="flex flex-col gap-2.5 border-t border-line px-4 py-3 sm:px-5">
          {error && (
            <Notice tone="danger" role="alert">
              <p>{error}</p>
            </Notice>
          )}
          {state.sopName && <p className="text-sm text-muted">Your document: {state.sopName}</p>}
          {state.allDone && !addingMore ? (
            <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-success/40 bg-success-soft px-4 py-4" role="status">
              <div>
                <p className="font-semibold">Interview finished: all {sections.length} sections covered.</p>
                <p className="mt-1 text-sm">
                  {hasCard ? 'Next: "Rebuild from my answers", then "Check & finish card".' : "Next: build your card and look it over."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a href={cardHref} className={buttonClass("primary")}>
                  {hasCard ? "Review my card →" : "Build my card →"}
                </a>
                <button type="button" onClick={() => setAddingMore(true)} className={buttonClass("ghost", "sm")}>
                  Add something I missed
                </button>
              </div>
            </div>
          ) : (
          <form onSubmit={send} className="flex flex-wrap items-end gap-2">
            <label className={buttonClass("secondary", "md", "cursor-pointer border-dashed")}>
              Upload doc
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                className="sr-only"
                disabled={pending}
                onChange={(e) => upload(e.target.files?.[0])}
              />
            </label>
            <label htmlFor="answer" className="sr-only">
              Your answer
            </label>
            <textarea
              id="answer"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={2}
              placeholder="Type your answer… (Enter to send, Shift+Enter for a new line)"
              className="min-w-[200px] flex-1 resize-y"
              disabled={pending}
            />
            <button type="submit" disabled={pending || !draft.trim()} className={buttonClass("primary")}>
              Send
            </button>
          </form>
          )}
          <p className="text-xs text-muted">Don&apos;t include patient names or health details in answers or uploads.</p>
        </div>
      </section>

      <aside className="flex w-full flex-col gap-4 lg:w-80">
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
          <h2 className="text-sm font-semibold text-muted">
            Card sections · {doneCount} of {sections.length}
          </h2>
          <ol className="mt-3 flex flex-col gap-2">
            {sections.map((s) => {
              const done = state.sectionsDone.includes(s.key);
              const now = s.key === current?.key;
              return (
                <li key={s.key} className="flex items-center gap-2.5 text-[0.9375rem]">
                  <span
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 rounded-full ${done ? "bg-success" : now ? "bg-primary" : "border border-line-strong bg-surface"}`}
                  />
                  <span className={done || now ? "text-foreground" : "text-muted"}>
                    <span className="sr-only">{done ? "Done: " : now ? "Current: " : "To do: "}</span>
                    {s.title}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <a href={cardHref} className={buttonClass(state.allDone || hasCard ? "primary" : "secondary", "md", "w-full")}>
          {hasCard ? "Review my card →" : "Build my card →"}
        </a>
        {!state.allDone && !hasCard && (
          <p className="text-sm text-muted">You can build it any time. Sections you haven&apos;t covered are marked for you to confirm.</p>
        )}
        <p className="text-sm text-muted">Your answers save as you go. Leave any time and pick up where you left off.</p>
        <Link href={home} className={buttonClass("ghost", "sm", "self-start")}>
          ← All cards
        </Link>
      </aside>
    </div>
  );
}
