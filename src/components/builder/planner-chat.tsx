"use client";

// A planner's chat (Social Media and Marketing: Flux, Kova): one free-flowing
// conversation for one month's plan. No parts to tick off: the planner leads
// (month, questions, outline, posts in batches), then "Build my plan PDF".
// mode "safehouse": a Mission 02 debrief (quick gap questions, then "Build my Trello card" or "Build my setup guide", then the self-check).

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { RichText } from "@/components/rich-text";
import { buttonClass, Notice } from "@/components/ui";
import type { Message } from "@/lib/builders";
import { sendMessage, type ChatState } from "@/lib/interview-actions";

function PlannerMessage({ m, name }: { m: Message; name: string }) {
  return (
    <article className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-4">
      <span className="text-xs font-bold text-info">{name}</span>
      <RichText text={m.text} className="text-[0.9375rem] leading-relaxed" />
    </article>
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

export function PlannerChat({
  slug,
  clinicId,
  home,
  plannerName,
  welcome,
  doctorName,
  initial,
  planHref,
  hasPlan,
  mode = "planner",
  proofHref,
  bookHref,
  trelloCard = false,
  sidebarTop,
}: {
  slug: string;
  clinicId?: string;
  home: string;
  plannerName: string;
  welcome: string;
  doctorName: string;
  initial: ChatState;
  planHref: string;
  hasPlan: boolean;
  mode?: "planner" | "safehouse";
  proofHref?: string;
  trelloCard?: boolean; // safehouse step that ends with a Trello card: same words as the card page
  bookHref?: string; // A-3: ends with booking the live install ("" = no booking link set: the coach reaches out)
  sidebarTop?: ReactNode; // extra panel at the top of the sidebar (Secret handshake: download / upload scripts)
}) {
  const sh = mode === "safehouse";
  const thing = trelloCard ? "Trello card" : "setup guide"; // matches the card page button
  const [state, setState] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const short = plannerName.replace(/:.*$/, "");

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: first.current ? "auto" : "smooth" });
    first.current = false;
  }, [state.messages.length, pending]);

  const started = state.messages.some((m) => m.role === "user");

  function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || pending) return;
    setError(null);
    setState((s) => ({ ...s, messages: [...s.messages, { role: "user", text, at: new Date().toISOString() }] }));
    setDraft("");
    start(async () => {
      const r = await sendMessage(slug, text, clinicId);
      if (r.ok) setState(r.data);
      else {
        setError(r.error);
        setDraft(text);
        setState((s) => ({ ...s, messages: s.messages.slice(0, -1) }));
      }
    });
  }

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
      <section aria-label="Planning chat" className="flex min-w-0 flex-col gap-3.5">
        <div
          ref={scroller}
          aria-live="polite"
          tabIndex={0}
          aria-label="Conversation"
          className="flex max-h-[68vh] min-h-[460px] flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-[var(--radius-card)] border border-line bg-surface-zebra p-3 sm:p-4"
        >
          <article className="flex flex-col gap-1.5 rounded-[var(--radius-card)] bg-primary-soft px-5 py-4">
            <span className="text-xs font-bold text-info">{short}</span>
            <p className="font-semibold">Welcome, {doctorName}.</p>
            <RichText text={welcome} className="text-[0.9375rem] leading-relaxed" />
          </article>
          {state.messages.filter((m) => m.kind !== "email").map((m, n) => (m.role === "user" ? <DoctorBubble key={n} text={m.text} /> : <PlannerMessage key={n} m={m} name={short} />))}
          {pending && (
            <p className="flex items-center gap-2 px-1 text-sm text-muted" role="status">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-hot" aria-hidden="true" />
              {sh ? "Writing…" : "Writing… longer batches of posts can take a minute or two."}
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
            Your message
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
            rows={4}
            placeholder={sh ? "Your answer…" : "Answer, ask for changes, or say “next batch”…"}
            className="resize-y border-0! bg-transparent! px-0! text-[0.9375rem] leading-relaxed shadow-none! focus-visible:outline-none"
            disabled={pending}
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="hidden text-xs text-muted sm:inline">Enter to send · Shift+Enter for a new line</span>
            <button type="submit" disabled={pending || !draft.trim()} className={buttonClass("hot", "md", "px-6")}>
              Send
            </button>
          </div>
        </form>
      </section>

      <aside className="flex flex-col gap-3.5">
        {sidebarTop}
        <section className="flex flex-col gap-2.5 rounded-[var(--radius-card)] bg-feature p-5 text-white border border-line">
          <span className="text-xs font-bold tracking-wider text-[#C3C7DA] uppercase">How it works</span>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed text-[#E4E6F0]">
            {sh ? (
              <>
                <li>Answer a few quick questions</li>
                <li>See your gaps and what VFDA recommends</li>
                <li>{trelloCard ? "Build your Trello card, push it and download the PDF" : "Build your setup guide and download the PDF"}</li>
                <li>{bookHref !== undefined ? "Book your live install: VFDA ticks this step after it" : "Tick your checklist: it opens your next step"}</li>
              </>
            ) : (
              <>
                <li>Pick the month and answer the questions</li>
                <li>Approve the calendar outline</li>
                <li>Approve the posts, a batch at a time</li>
                <li>Build your plan PDF</li>
              </>
            )}
          </ol>
        </section>
        <section className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <span className="text-sm font-semibold">{sh ? (hasPlan ? `Your ${thing}` : "When the questions are done") : hasPlan ? "Your plan PDF" : "When the month is written"}</span>
          <span className="text-[0.8125rem] leading-relaxed text-muted">
            {sh
              ? hasPlan
                ? "Changed anything here since? Rebuild it on the next page, then download the new PDF."
                : "Your gaps and the steps to fix them go into a branded PDF you follow."
              : hasPlan
                ? "Changed anything here since? Rebuild the plan on the next page, then download the new PDF."
                : "Everything you approved here goes into a branded PDF, with a weekly checklist your VA ticks off."}
          </span>
          <a href={planHref} className={buttonClass(hasPlan || started ? "primary" : "secondary", "md", "w-full")}>
            {sh ? (hasPlan ? `Review my ${thing} →` : `Build my ${thing} →`) : hasPlan ? "Review my plan →" : "Build my plan PDF →"}
          </a>
        </section>
        {sh && proofHref && hasPlan && (
          <section className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5">
            <span className="text-sm font-semibold">All set up?</span>
            <span className="text-[0.8125rem] leading-relaxed text-muted">When you&apos;ve followed the PDF, tick your checklist. Ticking it opens your next step.</span>
            <a href={proofHref} className={buttonClass("hot", "md", "w-full")}>
              Tick your checklist →
            </a>
          </section>
        )}
        {sh && bookHref !== undefined && hasPlan && (
          <section className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5">
            <span className="text-sm font-semibold">Last step: your live install</span>
            <span className="text-[0.8125rem] leading-relaxed text-muted">Do the prep in your PDF, then book about 30 minutes with VFDA. VFDA ticks this step after the session.</span>
            {bookHref ? (
              <a href={bookHref} target="_blank" rel="noreferrer" className={buttonClass("hot", "md", "w-full")}>
                Book your live install ↗
              </a>
            ) : (
              <span className="text-sm font-semibold">Your VFDA coach will reach out to book it.</span>
            )}
          </section>
        )}
        <p className="px-1.5 text-xs leading-relaxed text-muted">Never type patient names or health details here.</p>
        <Link href={home} className={buttonClass("ghost", "sm", "self-start")}>
          {sh ? "← Mission 02" : "← All cards"}
        </Link>
      </aside>
    </div>
  );
}
