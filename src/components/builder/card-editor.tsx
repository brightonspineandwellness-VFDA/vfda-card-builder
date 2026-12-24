"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { KeepOpen } from "@/components/builder/keep-open";
import { Button, buttonClass, Field, Notice } from "@/components/ui";
import type { CardDraft, Quality } from "@/lib/builders";
import { findList } from "@/lib/trello-lists";
import { buildCardAction, completeCardAction, listTrelloLists, pushCardAction, saveCardAction } from "@/lib/interview-actions";

type EditList = { name: string; items: string };
const toEdit = (c: CardDraft) => c.checklists.map((l) => ({ name: l.name, items: l.items.join("\n") }));
const fromEdit = (title: string, description: string, lists: EditList[]): CardDraft => ({
  title,
  description,
  checklists: lists.map((l) => ({ name: l.name, items: l.items.split("\n").map((i) => i.replace(/^[-•*]\s*/, "").trim()).filter(Boolean) })),
});

export function CardEditor({
  slug,
  clinicId,
  home,
  initial,
  boardName,
  defaultList,
  pushedUrl,
  pushEnabled,
  done,
  pdfHref,
  passed: passedInitially,
  lastCheck,
  interviewHref,
  isAdmin,
  planner = false,
  noun = "plan",
  finished = null,
  selfCheckHref,
  selfCheckDone = false,
  coach = false,
  bookHref,
  pdfDone = false,
}: {
  slug: string;
  clinicId?: string;
  home: string;
  initial: CardDraft | null;
  boardName: string | null;
  defaultList: string;
  pushedUrl: string | null;
  pushEnabled: boolean;
  done: boolean;
  pdfHref: string;
  passed: boolean;
  lastCheck: Quality | null;
  interviewHref: string;
  isAdmin: boolean;
  // A monthly Social Media and Marketing plan: ends as a PDF (no check, no Trello).
  planner?: boolean;
  noun?: string; // what a planner-style result is called: "plan", or "setup guide" for safehouse debriefs
  // The passing check for this card, if any: its safety items, mismatches and notes.
  finished?: Quality | null;
  // Mission 02 setup guides: the self-check that opens the next step, and whether it's ticked.
  selfCheckHref?: string;
  selfCheckDone?: boolean;
  // A-3: no checklist; the last step is the live install with VFDA (they tick it after). selfCheckDone = VFDA ticked it.
  coach?: boolean;
  bookHref?: string;
  pdfDone?: boolean; // this setup guide's PDF was downloaded on an earlier visit
}) {
  const [card, setCard] = useState<CardDraft | null>(initial);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [lists, setLists] = useState<EditList[]>(initial ? toEdit(initial) : []);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [building, setBuilding] = useState(false);

  const [trelloLists, setTrelloLists] = useState<{ id: string; name: string }[] | null>(null);
  const [trelloError, setTrelloError] = useState<string | null>(null);
  const [listId, setListId] = useState("");
  const [pushed, setPushed] = useState<{ url: string; updated: boolean; unlocked: string | null; coverIssue?: string | null } | null>(null);
  const [passed, setPassed] = useState(passedInitially);
  const [unlocked, setUnlocked] = useState<string | null>(null);
  const [critical, setCritical] = useState<string[]>(finished?.critical ?? []);
  const [notes, setNotes] = useState<string[]>(finished?.notes ?? []);
  const [conflicts, setConflicts] = useState<string[]>(finished?.conflicts ?? []);
  const [failed, setFailed] = useState<Quality | null>(lastCheck);
  const [checking, setChecking] = useState(false);
  // Only a real push says "creating it on your Trello board"; the refresh after a build is just saving.
  const [pushing, setPushing] = useState(false);
  // Push errors show under the push button (the page-level message is off-screen from the sidebar).
  const [pushError, setPushError] = useState<string | null>(null);
  // The PDF was downloaded on this page: show the next step.
  const [downloaded, setDownloaded] = useState(pdfDone);
  // Core cards push only after passing Check & finish (the server refuses otherwise). Plans and safehouse guides have no check.
  const pushLocked = !planner && !passed && !pushedUrl && !pushed;
  // Board linked and not on Trello yet: push first, PDF second (downloading the PDF seals an operation; the doctor isn't told).
  const pushFirst = pushEnabled && !planner && !trelloError && !pushedUrl && !pushed;
  const onTrello = !!(pushed || pushedUrl);
  // Setup guides with a Trello card follow the same order as core cards: Trello first, then the PDF.
  const plannerPushFirst = planner && pushEnabled && !trelloError && !onTrello;

  // The numbered steps across the top. The first one not done is "now": its button is the only one that pulses.
  type StepKey = "check" | "push" | "pdf" | "tick" | "book";
  const flow: { key: StepKey; label: string; done: boolean }[] = planner
    ? [
        ...(pushEnabled && !trelloError ? [{ key: "push" as const, label: "Push to Trello", done: onTrello }] : []),
        { key: "pdf", label: "Download PDF", done: downloaded || selfCheckDone },
        ...(selfCheckHref && !coach ? [{ key: "tick" as const, label: "Tick your checklist", done: selfCheckDone }] : []),
        ...(coach ? [{ key: "book" as const, label: "Book your live install", done: selfCheckDone }] : []),
      ]
    : [
        { key: "check", label: "Check & finish", done: passed },
        ...(pushEnabled && !trelloError ? [{ key: "push" as const, label: "Push to Trello", done: onTrello }] : []),
        { key: "pdf", label: "Download PDF", done: downloaded },
      ];
  const now = flow.find((f) => !f.done)?.key ?? null;
  const glow = (k: StepKey) => (now === k && !pending ? "pulse-cta" : undefined);
  // A finished step's button stays (to redo it) but goes grey, so the next step is the only bright one.
  const stepDone = (k: StepKey) => !!flow.find((f) => f.key === k)?.done;
  const btn = (k: StepKey, live: "primary" | "hot", size: "md" | "sm" = "md", extra = "") =>
    buttonClass(stepDone(k) ? "secondary" : live, size, [stepDone(k) ? "opacity-60" : glow(k), extra].filter(Boolean).join(" "));
  const what = planner ? (noun === "plan" ? "plan" : noun === "Trello card" ? "card" : "setup guide") : "card";
  const hint: Record<StepKey, string> = {
    check: "Read your card below and fix anything that's wrong (then press Save changes). When it looks right, press Check & finish card.",
    push: planner
      ? `Read your ${what} below and fix anything that's wrong (then press Save changes). When it looks right, press Push card to Trello.`
      : "Press Push card to Trello. It puts this card on your office's Trello board.",
    pdf: coach || (selfCheckHref && what === "setup guide") ? "Press Download PDF. It's your step-by-step setup guide." : selfCheckHref ? "Press Download PDF. It's your card, step by step." : `Press Download PDF to save your copy.`,
    tick: "Do the setup in your PDF. Then tick your checklist: ticking it is what clears this step.",
    book: bookHref
      ? "Book your live install with VFDA (about 30 minutes). Do the prep in your PDF first. VFDA ticks this step after your session; keep going with your next steps meanwhile."
      : "Your VFDA coach will reach out to book your live install (about 30 minutes). Do the prep in your PDF first; keep going with your next steps meanwhile.",
  };

  useEffect(() => {
    if (!pushEnabled) return;
    listTrelloLists(slug, clinicId).then((r) => {
      if (!r.ok) return setTrelloError(r.error);
      setTrelloLists(r.data);
      const match = findList(r.data, defaultList);
      setListId((match ?? r.data[0])?.id ?? "");
    });
  }, [slug, clinicId, defaultList, pushEnabled]);

  const load = (c: CardDraft, stillPassed = false) => {
    setPassed(stillPassed);
    setCard(c);
    setTitle(c.title);
    setDescription(c.description);
    setLists(toEdit(c));
    setDirty(false);
    // A rebuilt or saved card hasn't been checked yet: drop the last check's "Not finished yet" notice.
    setFailed(null);
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setDirty(true);
    setPassed(false);
  };

  const router = useRouter();
  function build() {
    setMessage(null);
    setBuilding(true);
    start(async () => {
      const r = await buildCardAction(slug, clinicId);
      setBuilding(false);
      if (r.ok) {
        load(r.data);
        // Re-read the page so anything built with the card (C-4's welcome email) shows under it.
        router.refresh();
      } else setMessage({ tone: "danger", text: r.error });
    });
  }

  async function saveNow(): Promise<boolean> {
    const r = await saveCardAction(slug, fromEdit(title, description, lists), clinicId);
    if (!r.ok) {
      setMessage({ tone: "danger", text: r.error });
      return false;
    }
    load(r.data.card, r.data.passed);
    return true;
  }

  function save() {
    setMessage(null);
    start(async () => {
      if (await saveNow()) setMessage({ tone: "success", text: "Saved." });
    });
  }

  function finish(force = false) {
    setMessage(null);
    setFailed(null);
    setChecking(true);
    start(async () => {
      if (dirty && !(await saveNow())) return setChecking(false);
      const r = await completeCardAction(slug, clinicId, force);
      setChecking(false);
      if (!r.ok) return setMessage({ tone: "danger", text: r.error });
      if (r.data.done) {
        setPassed(true);
        setUnlocked(r.data.unlocked);
        setCritical(r.data.quality.critical ?? []);
        setNotes(r.data.quality.notes ?? []);
        setConflicts(r.data.quality.conflicts ?? []);
      } else setFailed(r.data.quality);
    });
  }

  function push() {
    setMessage(null);
    setPushError(null);
    setPushing(true);
    start(async () => {
      try {
        if (dirty && !(await saveNow())) return;
        const r = await pushCardAction(slug, listId, clinicId);
        if (r.ok) setPushed(r.data);
        else setPushError(r.error);
      } finally {
        setPushing(false);
      }
    });
  }

  const keepOpen = (
    <KeepOpen
      active={pending}
      text={
        building
          ? `Building your ${planner ? noun : "card"}. This takes about a minute${planner && noun === "plan" ? " or two" : ""}.`
          : checking
            ? "Checking your card against VFDA's standard. This takes about a minute."
            : pushEnabled && pushing
              ? "Saving your card and creating it on your Trello board. This can take up to a minute."
              : "Saving your changes."
      }
    />
  );

  if (!card) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-6">
        {keepOpen}
        <h2>{planner ? `Ready to build your ${noun}?` : "Ready to build your card?"}</h2>
        <p className="text-muted">
          {planner
            ? noun === "plan"
              ? "I'll gather everything you approved in the chat (strategy, calendar and every post or piece) into your monthly plan, with a weekly checklist for your VA. You can edit it, then download the PDF. This can take a couple of minutes."
              : noun === "Trello card"
                ? "I'll turn the chat into your Trello card: VFDA's layout, in your office's words. You can edit it, push it to your board and download the PDF. This takes about a minute."
                : `I'll turn the chat into your ${noun}: your gaps and the steps to fix them. You can edit it, then download the PDF. This takes about a minute.`
            : `I'll turn your answers into your card in VFDA's format. You can review and edit it, then Check & finish${pushEnabled ? ", push it to Trello" : ""} and download your PDF. This takes about a minute.`}
        </p>
        <p className="text-sm font-semibold">Keep this page open while it builds.</p>
        {message && (
          <Notice tone={message.tone} role="alert">
            <p>{message.text}</p>
          </Notice>
        )}
        <Button variant="hot" onClick={build} disabled={pending}>
          {building ? (planner ? `Building your ${noun}…` : "Building your card…") : planner ? `Build my ${noun}` : "Build my card"}
        </Button>
      </div>
    );
  }

  // Push to Trello (core cards, and the two safehouse debriefs that make a yellow card: scripts and inbox rules).
  const trelloBlock = (
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <h2>Push to Trello</h2>
          {!pushEnabled ? (
            <Notice tone="info" title="Coming soon">
              <p>Melle is doing her magic on this one: pushing your card straight to your Trello board is on its way. For now, download the PDF.</p>
            </Notice>
          ) : trelloError ? (
            <Notice tone="warning">
              <p>{trelloError}</p>
            </Notice>
          ) : !trelloLists ? (
            <p className="text-sm text-muted" role="status">
              Loading your board…
            </p>
          ) : (
            <>
              <p className="text-sm">
                Board: <strong>{boardName ?? "your board"}</strong>
              </p>
              <Field label="List" htmlFor="list">
                <select id="list" value={listId} onChange={(e) => setListId(e.target.value)} className="w-full">
                  {trelloLists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </Field>
              {pushed ? (
                <Notice tone="success" title={pushed.updated ? "Card updated" : "Card created"} role="status">
                  <p>
                    It&apos;s on your board. VFDA&apos;s team was notified.
                    {pushed.coverIssue && (
                      <>
                        <br />
                        <strong>Color:</strong> {pushed.coverIssue}
                      </>
                    )}
                    {pushed.unlocked && (
                      <>
                        <br />
                        <strong>Unlocked:</strong> {pushed.unlocked}
                      </>
                    )}
                  </p>
                  <p className="flex flex-wrap gap-3">
                    <a href={pushed.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
                      Open card in Trello ↗
                    </a>
                    <a href={home} className="font-medium text-primary underline">
                      Back to your dashboard
                    </a>
                  </p>
                </Notice>
              ) : (
                <>
                  <Button variant={stepDone("push") ? "secondary" : "primary"} className={stepDone("push") ? "opacity-60" : glow("push")} onClick={push} disabled={pending || !listId || pushLocked}>
                    {pending ? "Working…" : pushedUrl ? "Push update to Trello" : "Push card to Trello"}
                  </Button>
                  <p className="text-sm text-muted">
                    {pushLocked
                      ? "Unlocks once your card passes Check & finish."
                      : pushedUrl
                        ? "Updates the same card: no duplicates."
                        : "Creates the card with its cover color, description, checklists and VFDA's review checklist."}
                  </p>
                  {pushError && (
                    <Notice tone="danger" role="alert">
                      <p>{pushError}</p>
                    </Notice>
                  )}
                  {pushedUrl && (
                    <a href={pushedUrl} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm", "self-start")}>
                      Open current card ↗
                    </a>
                  )}
                </>
              )}
            </>
          )}
        </div>
  );

  const stepper = (
    <nav aria-label="Your steps" className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <li className="flex items-center gap-2 text-sm font-semibold text-success">
          <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-success text-xs text-white">✓</span>
          Build
        </li>
        {flow.map((f, n) => (
          <li key={f.key} className="flex items-center gap-2 text-sm" aria-current={now === f.key ? "step" : undefined}>
            <span aria-hidden="true" className="text-muted">→</span>
            <span
              aria-hidden="true"
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${f.done ? "bg-success text-white" : now === f.key ? "bg-hot text-white" : "border border-line text-muted"}`}
            >
              {f.done ? "✓" : n + 2}
            </span>
            <span className={f.done ? "font-semibold text-success" : now === f.key ? "font-bold" : "text-muted"}>{f.label}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm" role="status">
        {now ? (
          <>
            <strong>Now:</strong> {hint[now]}
          </>
        ) : (
          <>
            <strong>All done.</strong> {coach ? "VFDA ticked your live install." : "Your next step is open on your dashboard."}{" "}
            <a href={home} className="font-medium text-primary underline">
              Go to your dashboard →
            </a>
          </>
        )}
      </p>
    </nav>
  );

  return (
    <div className="flex flex-col gap-4">
    {stepper}
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      {keepOpen}
      <section className="flex min-w-0 flex-1 flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>{planner ? `Your ${noun}` : "Your card"}</h2>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={build} disabled={pending}>
              {building ? "Rebuilding…" : planner ? "Rebuild from my chat" : "Rebuild from my answers"}
            </Button>
            <Button size="sm" variant="primary" onClick={save} disabled={pending || !dirty}>
              Save changes
            </Button>
          </div>
        </div>
        {message && (
          <Notice tone={message.tone} role={message.tone === "danger" ? "alert" : "status"}>
            <p>{message.text}</p>
          </Notice>
        )}
        <Field label={planner ? "Title" : "Card title"} htmlFor="title">
          <input id="title" value={title} onChange={(e) => edit(setTitle)(e.target.value)} className="w-full" />
        </Field>
        <Field
          label={planner ? `The ${noun}` : "Description"}
          htmlFor="desc"
          helper={planner ? "Markdown: ## and ### for headings, - for bullets, ** for bold." : "Markdown: ## for headings, ** for bold. [Doctor to confirm: …] marks anything you didn't cover."}
        >
          <textarea id="desc" value={description} onChange={(e) => edit(setDescription)(e.target.value)} rows={16} className="w-full font-mono text-sm" />
        </Field>
        <div className="flex flex-col gap-3">
          <h3>{planner ? (noun === "plan" ? "VA weekly checklists" : "Checklists") : "Checklists"}</h3>
          {lists.map((l, n) => (
            <div key={n} className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-line p-3">
              <div className="flex gap-2">
                <label className="sr-only" htmlFor={`cl-${n}`}>
                  Checklist name
                </label>
                <input
                  id={`cl-${n}`}
                  value={l.name}
                  onChange={(e) => edit(setLists)(lists.map((x, i) => (i === n ? { ...x, name: e.target.value } : x)))}
                  className="flex-1 font-semibold"
                />
                <Button size="sm" variant="danger" onClick={() => edit(setLists)(lists.filter((_, i) => i !== n))} aria-label={`Remove checklist ${l.name}`}>
                  Remove
                </Button>
              </div>
              <label className="sr-only" htmlFor={`cli-${n}`}>
                Items, one per line
              </label>
              <textarea
                id={`cli-${n}`}
                value={l.items}
                onChange={(e) => edit(setLists)(lists.map((x, i) => (i === n ? { ...x, items: e.target.value } : x)))}
                rows={Math.min(10, Math.max(3, l.items.split("\n").length + 1))}
                className="w-full text-[0.9375rem]"
              />
              <p className="text-xs text-muted">One item per line.</p>
            </div>
          ))}
          <Button size="sm" className="self-start" onClick={() => edit(setLists)([...lists, { name: "New checklist", items: "" }])}>
            + Add checklist
          </Button>
        </div>
      </section>

      {planner ? (
        <aside className="flex w-full flex-col gap-4 lg:w-80">
          <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border-2 border-hot bg-surface p-5">
            <h2>Your {noun} PDF</h2>
            {dirty ? (
              <p className="text-sm text-muted">Save your changes first, then download the PDF.</p>
            ) : plannerPushFirst ? (
              <>
                <span className={buttonClass("secondary", "md", "pointer-events-none opacity-50")} aria-disabled="true">
                  Download PDF (after the push)
                </span>
                <p className="text-sm text-muted">Push your card to Trello first (below), then download your PDF.</p>
              </>
            ) : (
              <a href={pdfHref} className={btn("pdf", "primary")} download onClick={() => setDownloaded(true)}>
                {stepDone("pdf") ? "Download PDF again" : "Download PDF"}
              </a>
            )}
            <p className="text-sm text-muted">
              {noun === "plan"
                ? "Branded with Virtual Front Desk Academy, with a weekly checklist your VA ticks off as each one is done."
                : coach
                  ? "Branded with Virtual Front Desk Academy. Do the prep in it before your live install."
                  : "Branded with Virtual Front Desk Academy. Follow it, then tick your checklist."}
            </p>
            {coach &&
              (selfCheckDone ? (
                <Notice tone="success" title="Live install done" role="status">
                  <p className="text-sm">VFDA ticked this step after your session.</p>
                  <p className="mt-2">
                    <a href={home} className={buttonClass("primary", "sm")}>
                      Go to your dashboard →
                    </a>
                  </p>
                </Notice>
              ) : stepDone("pdf") ? (
                <Notice tone="warning" title="Last step: book your live install" role="status">
                  <p className="text-sm">
                    About 30 minutes with VFDA, at the computer your VA will use, with your admin login ready. VFDA ticks this step after the session. Keep going
                    with your next steps meanwhile.
                  </p>
                  <p className="mt-2">
                    {bookHref ? (
                      <a href={bookHref} target="_blank" rel="noreferrer" className={buttonClass("hot", "md", glow("book"))}>
                        Book your live install ↗
                      </a>
                    ) : (
                      <span className="text-sm font-semibold">Your VFDA coach will reach out to book it.</span>
                    )}
                  </p>
                </Notice>
              ) : null)}
            {selfCheckHref &&
              (selfCheckDone ? (
                <Notice tone="success" title="Checklist ticked" role="status">
                  <p className="text-sm">This step is done. Your next step is open on your dashboard.</p>
                  <p className="mt-2">
                    <a href={home} className={buttonClass("primary", "sm")}>
                      Go to your dashboard →
                    </a>
                  </p>
                </Notice>
              ) : downloaded ? (
                <Notice tone="warning" title="Last step: tick your checklist" role="status">
                  <p className="text-sm">
                    This step isn&apos;t cleared until you tick this one. Do the setup in your PDF, then tick each item. Not finished yet? Come back any time:
                    it&apos;s the <strong>Tick your checklist</strong> button on your dashboard.
                  </p>
                  <p className="mt-2">
                    <a href={selfCheckHref} className={buttonClass("hot", "md", glow("tick"))}>
                      Tick your checklist →
                    </a>
                  </p>
                </Notice>
              ) : null)}
            <a href={interviewHref} className={buttonClass("ghost", "sm", "self-start")}>
              ← Back to the chat
            </a>
            <a href={home} className={buttonClass("ghost", "sm", "self-start")}>
              All cards
            </a>
          </div>
          {pushEnabled && trelloBlock}
        </aside>
      ) : (
      <aside className="flex w-full flex-col gap-4 lg:w-80">
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border-2 border-hot bg-surface p-5">
          <h2>Finish your card</h2>
          {passed ? (
            <>
              <Notice tone="success" title="Card finished" role="status">
                <p>
                  {unlocked ? (
                    <>
                      <strong>Unlocked:</strong> {unlocked}.{" "}
                    </>
                  ) : null}
                  <a href={home} className="font-medium text-primary underline">
                    Back to your cards
                  </a>
                </p>
              </Notice>
              {critical.length > 0 && (
                <Notice tone="warning" title="Safety items VFDA will help you set up">
                  <p className="text-sm">
                    These protect your patients and your practice. VFDA has been told and will go over them with you before your VA does this work. You
                    don&apos;t need to solve them on your own.
                  </p>
                  <ul className="list-disc pl-5 text-sm">
                    {critical.map((c, n) => (
                      <li key={n}>{c}</li>
                    ))}
                  </ul>
                </Notice>
              )}
              {conflicts.length > 0 && (
                <Notice tone="warning" title="Answers that don't match">
                  <p className="text-sm">VFDA will confirm these with you. They&apos;re listed on your PDF too.</p>
                  <ul className="list-disc pl-5 text-sm">
                    {conflicts.map((c, n) => (
                      <li key={n}>{c}</li>
                    ))}
                  </ul>
                </Notice>
              )}
              {notes.length > 0 && (
                <Notice tone="info" title="Noted for VFDA review">
                  <p className="text-sm">These didn&apos;t stop your card. VFDA will go over them with you; you can also add detail any time and rebuild.</p>
                  <ul className="list-disc pl-5 text-sm">
                    {notes.map((c, n) => (
                      <li key={n}>{c}</li>
                    ))}
                  </ul>
                </Notice>
              )}
              {pushFirst ? (
                <>
                  <p className="text-sm font-semibold">Step 1 of 2: push your card to Trello</p>
                  <Button variant="hot" className={glow("push")} onClick={push} disabled={pending || !listId}>
                    {pending ? "Pushing…" : !trelloLists ? "Loading your board…" : "Push card to Trello"}
                  </Button>
                  {pushError && (
                    <Notice tone="danger" role="alert">
                      <p>{pushError}</p>
                    </Notice>
                  )}
                  <p className="text-sm text-muted">
                    It goes to <strong>{trelloLists?.find((l) => l.id === listId)?.name ?? "your board"}</strong>. Change the list under Push to Trello if needed.
                  </p>
                  <p className="text-sm font-semibold text-muted">Step 2 of 2: download your PDF</p>
                  <span className={buttonClass("secondary", "md", "pointer-events-none self-start opacity-50")} aria-disabled="true">
                    Download PDF (after the push)
                  </span>
                  <p className="text-sm text-muted">Trello first, then your PDF.</p>
                </>
              ) : (
                <>
                  {pushEnabled && !planner && (pushed || pushedUrl) && <p className="text-sm font-semibold">Step 2 of 2: download your PDF</p>}
                  <a href={pdfHref} className={btn("pdf", "primary")} download onClick={() => setDownloaded(true)}>
                    {downloaded ? "Download PDF again" : "Download PDF"}
                  </a>
                  <p className="text-sm text-muted">Branded with Virtual Front Desk Academy on every page, ready to save, print or share with your VA.</p>
                  {downloaded && (
                    <Notice tone="success" title="This one's done" role="status">
                      <p className="text-sm">{unlocked ? <>Next up: <strong>{unlocked}</strong>. It&apos;s open on your dashboard.</> : "Your next step is waiting on your dashboard."}</p>
                      <p className="mt-2">
                        <a href={home} className={buttonClass("primary", "sm")}>
                          Go to your dashboard →
                        </a>
                      </p>
                    </Notice>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {done && !failed && (
                <Notice tone="info">
                  <p>This card changed after it was finished. Check it again to get the final PDF.</p>
                </Notice>
              )}
              <p className="text-sm text-muted">
                VFDA checks your card, then you {pushEnabled ? "push it to Trello and " : ""}download your PDF. Gaps, answers that don&apos;t match and safety items are listed on the PDF for VFDA to go over with you.
              </p>
              <Button variant="hot" className={glow("check")} onClick={() => finish()} disabled={pending}>
                {checking ? "Checking your card…" : "Check & finish card"}
              </Button>
              <span className="text-sm text-muted">Keep this page open until it&apos;s done{pushEnabled ? ", including the Trello push" : ""}.</span>
              {failed?.needs_review && !failed.issues.length && !failed.invented.length && (
                <Notice tone="info" title="Sent to VFDA for review" role="status">
                  <p>{failed.summary} We&apos;ve let VFDA know; they&apos;ll be in touch. You can keep working on your other open cards.</p>
                </Notice>
              )}
              {failed && (failed.issues.length > 0 || failed.invented.length > 0) && (
                <Notice tone="warning" title="Not finished yet" role="alert">
                  <p>{failed.summary}</p>
                  <ul className="list-disc pl-5 text-sm">
                    {failed.issues.map((i, n) => (
                      <li key={n}>
                        <strong>{i.section}:</strong> {i.problem}
                      </li>
                    ))}
                    {failed.invented.length > 0 && (
                      <li>
                        <strong>Added by the builder, not from your answers:</strong> {failed.invented.map((x) => `"${x}"`).join("; ")}
                      </li>
                    )}
                  </ul>
                  <p className="text-sm">
                    The builder has these questions waiting for you. Rough answers are fine, and if your office doesn&apos;t have a process yet, just
                    say so (&quot;we don&apos;t have a process for this&quot;). Then come back here: <strong>Rebuild from my answers</strong>, then{" "}
                    <strong>Check &amp; finish card</strong>, then {pushEnabled && <><strong>Push card to Trello</strong>, then </>}<strong>Download PDF</strong>.
                  </p>
                  <p>
                    <a href={interviewHref} className={buttonClass("primary", "sm")}>
                      Back to the interview
                    </a>
                  </p>
                </Notice>
              )}
              {failed && isAdmin && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="self-start"
                  disabled={pending}
                  onClick={() => {
                    if (confirm("Finish this card anyway, without passing the check? This unlocks the next card for the clinic.")) finish(true);
                  }}
                >
                  Finish anyway (VFDA only)
                </Button>
              )}
              {dirty || pushEnabled ? null : (
                <a href={pdfHref} className={buttonClass("ghost", "sm", "self-start")} download>
                  Download draft PDF
                </a>
              )}
            </>
          )}
        </div>

        {trelloBlock}
      </aside>
      )}
    </div>
    </div>
  );
}
