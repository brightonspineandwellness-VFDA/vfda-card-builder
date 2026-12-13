"use client";

import { useEffect, useState, useTransition } from "react";
import { Button, buttonClass, Field, Notice } from "@/components/ui";
import type { CardDraft } from "@/lib/builders";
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
  const [pushed, setPushed] = useState<{ url: string; updated: boolean; unlocked: string | null } | null>(null);
  const [finished, setFinished] = useState<{ unlocked: string | null } | null>(done ? { unlocked: null } : null);

  useEffect(() => {
    if (!pushEnabled) return;
    listTrelloLists(slug, clinicId).then((r) => {
      if (!r.ok) return setTrelloError(r.error);
      setTrelloLists(r.data);
      const want = defaultList.trim().toLowerCase();
      const match = want ? r.data.find((l) => l.name.toLowerCase() === want) ?? r.data.find((l) => l.name.toLowerCase().startsWith(want)) : undefined;
      setListId((match ?? r.data[0])?.id ?? "");
    });
  }, [slug, clinicId, defaultList, pushEnabled]);

  const load = (c: CardDraft) => {
    setCard(c);
    setTitle(c.title);
    setDescription(c.description);
    setLists(toEdit(c));
    setDirty(false);
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setDirty(true);
  };

  function build() {
    setMessage(null);
    setBuilding(true);
    start(async () => {
      const r = await buildCardAction(slug, clinicId);
      setBuilding(false);
      if (r.ok) load(r.data);
      else setMessage({ tone: "danger", text: r.error });
    });
  }

  async function saveNow(): Promise<boolean> {
    const r = await saveCardAction(slug, fromEdit(title, description, lists), clinicId);
    if (!r.ok) {
      setMessage({ tone: "danger", text: r.error });
      return false;
    }
    load(r.data);
    return true;
  }

  function save() {
    setMessage(null);
    start(async () => {
      if (await saveNow()) setMessage({ tone: "success", text: "Saved." });
    });
  }

  function finish() {
    setMessage(null);
    start(async () => {
      if (dirty && !(await saveNow())) return;
      const r = await completeCardAction(slug, clinicId);
      if (r.ok) setFinished(r.data);
      else setMessage({ tone: "danger", text: r.error });
    });
  }

  function push() {
    setMessage(null);
    start(async () => {
      if (dirty && !(await saveNow())) return;
      const r = await pushCardAction(slug, listId, clinicId);
      if (r.ok) setPushed(r.data);
      else setMessage({ tone: "danger", text: r.error });
    });
  }

  if (!card) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-6">
        <h2>Ready to build your card?</h2>
        <p className="text-muted">I&apos;ll turn your answers into a Trello card you can review and edit before it goes to your board. This takes about a minute.</p>
        {message && (
          <Notice tone={message.tone} role="alert">
            <p>{message.text}</p>
          </Notice>
        )}
        <Button variant="primary" onClick={build} disabled={pending}>
          {building ? "Building your card…" : "Build my card"}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <section className="flex min-w-0 flex-1 flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(16,24,40,0.06)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Your card</h2>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={build} disabled={pending}>
              {building ? "Rebuilding…" : "Rebuild from my answers"}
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
        <Field label="Card title" htmlFor="title">
          <input id="title" value={title} onChange={(e) => edit(setTitle)(e.target.value)} className="w-full" />
        </Field>
        <Field label="Description" htmlFor="desc" helper="Markdown: ## for headings, ** for bold. [Doctor to confirm: …] marks anything you didn't cover.">
          <textarea id="desc" value={description} onChange={(e) => edit(setDescription)(e.target.value)} rows={16} className="w-full font-mono text-sm" />
        </Field>
        <div className="flex flex-col gap-3">
          <h3>Checklists</h3>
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

      <aside className="flex w-full flex-col gap-4 lg:w-80">
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
          <h2>Download your card</h2>
          <p className="text-sm text-muted">A PDF with the Virtual Front Desk Academy brand on every page, ready to save, print or share with your VA.</p>
          {dirty ? (
            <Button variant="primary" onClick={save} disabled={pending}>
              Save changes, then download
            </Button>
          ) : (
            <a href={pdfHref} className={buttonClass("primary")} download>
              Download PDF
            </a>
          )}
          {!pushEnabled &&
            (finished ? (
              <Notice tone="success" title="Card done" role="status">
                <p>
                  {finished.unlocked ? (
                    <>
                      <strong>Unlocked:</strong> {finished.unlocked}.{" "}
                    </>
                  ) : null}
                  <a href={home} className="font-medium text-primary underline">
                    Back to your cards
                  </a>
                </p>
              </Notice>
            ) : (
              <>
                <Button onClick={finish} disabled={pending}>
                  {pending ? "Working…" : "Mark card done"}
                </Button>
                <p className="text-sm text-muted">Marks this card finished and opens your next one.</p>
              </>
            ))}
        </div>

        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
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
                      Next card
                    </a>
                  </p>
                </Notice>
              ) : (
                <>
                  <Button variant="primary" onClick={push} disabled={pending || !listId}>
                    {pending ? "Working…" : pushedUrl ? "Push update to Trello" : "Push card to Trello"}
                  </Button>
                  <p className="text-sm text-muted">
                    {pushedUrl ? "Updates the same card: no duplicates." : "Creates the card with its cover color, description, checklists and VFDA's review checklist."}
                  </p>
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
      </aside>
    </div>
  );
}
