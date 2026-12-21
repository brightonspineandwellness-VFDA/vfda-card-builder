"use client";

// The interview, Option B layout: the card's parts on the left, the
// conversation in the middle (builder cards, the doctor's answers as bubbles,
// green "captured" chips, "saved for later" notes, the current question in its
// own box, then the answer box), and what's been captured so far on the right.

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { RichText } from "@/components/rich-text";
import { buttonClass, Notice } from "@/components/ui";
import type { Message, Section } from "@/lib/builders";
import { sendMessage, uploadDoc, type ChatState } from "@/lib/interview-actions";
import { shrinkForUpload } from "@/lib/client-upload";

const ACCEPT = ".docx,.pdf,.txt,.md";

function Captured({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Captured for your card">
      {items.map((c, n) => (
        <li key={n} className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-[0.8125rem] font-semibold text-accent">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
            <path d="M5 12l5 5L20 7" />
          </svg>
          {c}
        </li>
      ))}
    </ul>
  );
}

function SavedNotes({ saved }: { saved: { fact: string; card: string }[] }) {
  return (
    <>
      {saved.map((s, n) => (
        <div key={n} className="flex items-start gap-2.5 rounded-2xl border border-dashed border-[#E3B867] bg-warning-soft px-4 py-3 text-[0.8125rem] leading-relaxed text-warning">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="mt-0.5 shrink-0">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4l3 2" />
          </svg>
          <span>
            Saved for later: <b>{s.fact}</b> belongs to your {s.card} card. I&apos;ll reuse it there.
          </span>
        </div>
      ))}
    </>
  );
}

function BuilderCard({ m }: { m: Message }) {
  const tone =
    m.kind === "redirect" ? "border-[#E3B867] bg-warning-soft" : m.kind === "check" ? "border-hot/40 bg-hot-soft" : "border-line bg-surface";
  const who = m.kind === "check" ? "VFDA completeness check" : m.kind === "redirect" ? "Card builder · other card" : m.kind === "update" ? "Card builder · VFDA update" : "Card builder";
  return (
    <>
      <article className={`flex flex-col gap-3 rounded-[var(--radius-card)] border px-5 py-4 ${tone}`}>
        <span className="text-xs font-bold text-info">{who}</span>
        {m.captured?.length ? (
          <>
            <p className="text-[0.9375rem]">Got it. Here&apos;s what goes on your card:</p>
            <Captured items={m.captured} />
          </>
        ) : null}
        <RichText text={m.text} className="text-[0.9375rem] leading-relaxed" />
      </article>
      {m.saved?.length ? <SavedNotes saved={m.saved} /> : null}
    </>
  );
}

function DoctorBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-[20px_20px_6px_20px] bg-primary px-4 py-3 text-[0.9375rem] leading-relaxed text-primary-fg sm:max-w-[78%]">
        <RichText text={text} />
      </div>
    </div>
  );
}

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
  pushStep = false,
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
  // The card goes to Trello before the PDF.
  pushStep?: boolean;
}) {
  const [state, setState] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [waiting, setWaiting] = useState<"reply" | "upload" | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const first = useRef(true);

  // The conversation scrolls in its own box, kept at the latest message (the
  // current question). Only the box scrolls, never the page.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: first.current ? "auto" : "smooth" });
    first.current = false;
  }, [state.messages.length, waiting]);

  const doneCount = sections.filter((s) => state.sectionsDone.includes(s.key)).length;
  const current = sections.find((s) => !state.sectionsDone.includes(s.key));
  const currentNo = current ? sections.indexOf(current) + 1 : sections.length;
  const pct = sections.length ? Math.round((doneCount / sections.length) * 100) : 0;

  // The builder's latest message, when it's waiting on the doctor, is the current question.
  const last = state.messages.at(-1);
  const asking = last?.role === "assistant" && !waiting ? last : null;
  const history = asking ? state.messages.slice(0, -1) : state.messages;
  const capturedAll = state.messages.flatMap((m) => m.captured ?? []);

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

  function upload(picked: File | undefined) {
    if (!picked || pending) return;
    setError(null);
    setWaiting("upload");
    start(async () => {
      try {
        const small = await shrinkForUpload(picked);
        if (!small.ok) return setError(small.error);
        const form = new FormData();
        form.set("file", small.file);
        const r = await uploadDoc(slug, form, clinicId);
        if (r.ok) setState(r.data);
        else setError(r.error);
      } catch (e) {
        console.error("upload:", e);
        setError("The upload didn't go through (it may be too big or took too long). Reload the page: if your file isn't in the chat, try again or split it.");
      } finally {
        setWaiting(null);
        if (fileRef.current) fileRef.current.value = "";
      }
    });
  }

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[250px_minmax(0,1fr)_260px] lg:items-start xl:grid-cols-[270px_minmax(0,1fr)_280px]">
      {/* Left: the card's parts */}
      <aside className="order-2 flex flex-col gap-3.5 lg:order-1">
        <section aria-label="Your card's parts" className="flex flex-col gap-3.5 rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base">Your card</h2>
            <span className="text-sm font-semibold text-muted">
              {doneCount} of {sections.length} parts
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Parts covered">
            <div className="h-1.5 rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
          <ol className="flex flex-col gap-1">
            {sections.map((s) => {
              const done = state.sectionsDone.includes(s.key);
              const now = s.key === current?.key;
              return (
                <li key={s.key} className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${now ? "bg-hot-soft" : ""}`}>
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${done ? "border-accent bg-accent text-primary-fg" : now ? "border-hot bg-surface text-hot" : "border-line bg-surface"}`}
                  >
                    {done ? "✓" : now ? "•" : ""}
                  </span>
                  <span className={`text-sm ${now ? "font-bold" : done ? "font-medium" : "text-muted"}`}>
                    <span className="sr-only">{done ? "Done: " : now ? "Current: " : "To do: "}</span>
                    {s.title}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
        {state.sopName && (
          <section className="flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-4">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0 text-accent">
              <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
              <path d="M14 3v6h6" />
            </svg>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-sm font-semibold">{state.sopName}</span>
              <span className="text-xs leading-relaxed text-muted">Your document. I only ask about what it doesn&apos;t cover.</span>
            </span>
          </section>
        )}
        <p className="px-1.5 text-xs leading-relaxed text-muted">Never type patient names or health details in your answers or uploads.</p>
      </aside>

      {/* Middle: the conversation */}
      <section aria-label="Interview" className="order-1 flex min-w-0 flex-col gap-3.5 lg:order-2">
        <div
          ref={scroller}
          aria-live="polite"
          tabIndex={0}
          aria-label="Conversation"
          className="flex max-h-[62vh] min-h-[420px] flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-[var(--radius-card)] border border-line bg-surface-zebra p-3 sm:p-4"
        >
          <article className="flex flex-col gap-1.5 rounded-[var(--radius-card)] bg-primary-soft px-5 py-4">
            <span className="text-xs font-bold text-info">Card builder</span>
            <p className="font-semibold">Welcome, {doctorName}.</p>
            <RichText text={welcome} className="text-[0.9375rem] leading-relaxed" />
          </article>

          {history.map((m, n) => (m.role === "user" ? <DoctorBubble key={n} text={m.text} /> : <BuilderCard key={n} m={m} />))}

          {asking && (
            <>
              {asking.captured?.length ? (
                <article className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-4">
                  <span className="text-xs font-bold text-info">Card builder</span>
                  <p className="text-[0.9375rem]">Got it. Here&apos;s what goes on your card:</p>
                  <Captured items={asking.captured} />
                </article>
              ) : null}
              {asking.saved?.length ? <SavedNotes saved={asking.saved} /> : null}
              <article
                className={`flex flex-col gap-2.5 rounded-[var(--radius-card)] border-2 bg-surface px-6 py-5 ${asking.kind === "redirect" ? "border-[#E3B867]" : "border-hot"}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wide text-hot uppercase">
                    {asking.kind === "check"
                      ? "VFDA completeness check"
                      : asking.kind === "update"
                        ? "VFDA update · clarifying questions"
                        : current
                        ? `Part ${currentNo} of ${sections.length} · ${current.title}`
                        : "All parts covered"}
                  </span>
                  <span className="text-xs text-muted">Short answers are fine</span>
                </div>
                <RichText
                  text={asking.text}
                  className={
                    asking.kind === "check" || asking.kind === "update" || asking.text.length > 280
                      ? "text-[0.9375rem] leading-relaxed"
                      : "font-[family-name:var(--font-display)] text-[1.125rem] leading-relaxed font-medium sm:text-[1.1875rem]"
                  }
                />
              </article>
            </>
          )}

          {waiting && (
            <p className="flex items-center gap-2 px-1 text-sm text-muted" role="status">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-hot" aria-hidden="true" />
              {waiting === "upload" ? "Reading your document… this can take up to a minute." : "Thinking…"}
            </p>
          )}
        </div>

        {error && (
          <Notice tone="danger" role="alert">
            <p>{error}</p>
          </Notice>
        )}
        <form onSubmit={send} className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line-strong/40 bg-surface p-4">
          <label htmlFor="answer" className="text-sm font-semibold text-muted">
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
            rows={3}
            placeholder="Type your answer…"
            className="resize-y border-0! bg-transparent! px-0! text-[0.9375rem] leading-relaxed shadow-none! focus-visible:outline-none"
            disabled={pending}
          />
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <label className={buttonClass("secondary", "md", "cursor-pointer")}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
              </svg>
              Upload doc
              <input ref={fileRef} type="file" accept={ACCEPT} className="sr-only" disabled={pending} onChange={(e) => upload(e.target.files?.[0])} />
            </label>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-muted sm:inline">Enter to send · Shift+Enter for a new line</span>
              <button type="submit" disabled={pending || !draft.trim()} className={buttonClass("hot", "md", "px-6")}>
                Send
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Right: the card taking shape */}
      <aside className="order-3 flex flex-col gap-3.5">
        <section aria-label="Captured so far" className="flex flex-col gap-3 rounded-[var(--radius-card)] bg-feature p-5 text-white border border-line">
          <span className="text-xs font-bold tracking-wider text-[#C3C7DA] uppercase">Card taking shape</span>
          {capturedAll.length ? (
            <>
              <span className="font-[family-name:var(--font-display)] text-3xl font-bold">
                {capturedAll.length}
                <span className="ml-1.5 text-sm font-semibold text-[#C3C7DA]">details captured</span>
              </span>
              <ul className="flex flex-col gap-2">
                {capturedAll.slice(-8).map((c, n) => (
                  <li key={n} className="rounded-xl bg-feature-item px-3 py-2 text-[0.8125rem] leading-snug">
                    {c}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm leading-relaxed text-[#C3C7DA]">What you tell me shows up here as it goes onto your card.</p>
          )}
        </section>
        <section className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <span className="text-sm font-semibold">{state.allDone ? "All parts are green" : `When all ${sections.length} parts are green`}</span>
          <span className="text-[0.8125rem] leading-relaxed text-muted">
            {hasCard
              ? `Answered more? On the card page: Rebuild from my answers, then Check & finish, then ${pushStep ? "Push card to Trello, then " : ""}Download PDF.`
              : `Build your card, then Check & finish, then ${pushStep ? "push it to Trello, then " : ""}download the PDF.`}
          </span>
          <a href={cardHref} className={buttonClass(state.allDone || hasCard ? "primary" : "secondary", "md", "w-full")}>
            {hasCard ? "Review my card →" : "Build my card →"}
          </a>
          {!state.allDone && !hasCard && <span className="text-xs leading-relaxed text-muted">You can build it any time; anything not covered is flagged for review.</span>}
        </section>
        <Link href={home} className={buttonClass("ghost", "sm", "self-start")}>
          ← All cards
        </Link>
      </aside>
    </div>
  );
}
