import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton, ActionForm, ImportPrompt } from "@/components/admin/forms";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { Badge, Card, Field, PageHeader, StatusBadge } from "@/components/ui";
import { addKnowledge, removeKnowledge, rollbackBuilder, saveBuilder } from "@/lib/admin-actions";
import { requireRole } from "@/lib/auth";
import { getBuilder, getKnowledge, getVersion, LABEL_COLORS, listVersionHistory, sectionsToText } from "@/lib/builders";
import { createAdminClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const showDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

// Interview turns, reading uploads and building the card can take a while.
export const maxDuration = 300;

export default function BuilderEditPage({ params }: PageProps<"/admin/builders/[id]">) {
  return (
    <SignedInPage area="VFDA admin">
      <Suspense fallback={<Loading />}>
        <Editor params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("vfda_admin");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const builder = await getBuilder(db, { id });
  if (!builder) notFound();
  const [v, history, files] = await Promise.all([getVersion(db, builder.current_version_id), listVersionHistory(db, id), getKnowledge(db, id)]);

  return (
    <>
      <PageHeader
        title={builder.name}
        badge={<StatusBadge label={builder.active ? "Live" : "Hidden"} />}
        breadcrumbs={[{ label: "Clinics", href: "/admin" }, { label: "Builders", href: "/admin/builders" }, { label: builder.name }]}
        description={`Version ${v?.version ?? "–"} is live. Saving a change makes a new version, live for every clinic at once.`}
      />
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <Card title="Builder">
            <ActionForm action={saveBuilder.bind(null, id)} submit="Save">
              <input type="hidden" name="imported" id="imported" defaultValue="0" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name doctors see" htmlFor="name">
                  <input id="name" name="name" defaultValue={builder.name} required className="w-full" />
                </Field>
                <Field label="Trello card title" htmlFor="card_title">
                  <input id="card_title" name="card_title" defaultValue={builder.card_title} required className="w-full" />
                </Field>
                <Field label="Label color" htmlFor="color">
                  <select id="color" name="color" defaultValue={builder.label_color} className="w-full">
                    {LABEL_COLORS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Label name" htmlFor="label_name">
                  <input id="label_name" name="label_name" defaultValue={builder.label_name} className="w-full" />
                </Field>
                <Field label="Default Trello list" htmlFor="default_list">
                  <input id="default_list" name="default_list" defaultValue={builder.default_list} className="w-full" />
                </Field>
                <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
                  <input type="checkbox" name="active" defaultChecked={builder.active} />
                  Live: doctors see this builder
                </label>
              </div>
              <Field label="One-line description" htmlFor="blurb" helper="Shown on the doctor's card grid.">
                <input id="blurb" name="blurb" defaultValue={v?.blurb} maxLength={200} className="w-full" />
              </Field>
              <Field label="Welcome message" htmlFor="welcome" helper="Shown when the doctor opens the builder, under “Welcome, Dr. …”. **bold** works; blank line = new paragraph.">
                <textarea id="welcome" name="welcome" defaultValue={v?.welcome} rows={7} className="w-full" />
              </Field>
              <Field label="Scope" htmlFor="scope" helper="What this builder covers, in a few sentences. The scope check uses it to keep the builder on topic and send other questions to the right builder.">
                <textarea id="scope" name="scope" defaultValue={v?.scope} rows={4} required className="w-full" />
              </Field>
              <Field
                label="Sections and questions"
                htmlFor="sections"
                helper='One section per "## Title" line, its opening question on the lines below. The first question is asked right after the welcome.'
              >
                <textarea id="sections" name="sections" defaultValue={v ? sectionsToText(v.sections) : ""} rows={16} className="w-full font-mono text-sm" />
              </Field>
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="system_prompt" className="text-sm font-semibold">
                    System prompt (this builder&apos;s instructions)
                  </label>
                  <ImportPrompt targetId="system_prompt" flagId="imported" />
                </div>
                <textarea id="system_prompt" name="system_prompt" defaultValue={v?.system_prompt} rows={16} className="w-full font-mono text-sm" />
                <p className="text-sm text-muted">
                  Added on top of VFDA&apos;s fixed interview rules (one question at a time, follow-ups, stay in scope, never medical advice).
                </p>
              </div>
              <Field label="What changed (for the version history)" htmlFor="note">
                <input id="note" name="note" maxLength={200} placeholder="e.g. Imported from GPT Vault" className="w-full" />
              </Field>
            </ActionForm>
          </Card>
        </div>

        <aside className="flex w-full flex-col gap-5 lg:w-96">
          <Card title="Knowledge files" description="Reference text this builder reads on every turn (VFDA standards, example cards).">
            {files.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {files.map((f) => (
                  <li key={f.id} className="flex items-start justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block break-words text-[0.9375rem]">{f.name}</span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <Badge tone={f.source === "claude_project" ? "accent" : "info"}>{f.source === "claude_project" ? "Claude Project" : "Uploaded here"}</Badge>
                        {showDate(f.created_at)} · {f.content.length.toLocaleString()} chars
                      </span>
                    </span>
                    <ActionButton action={removeKnowledge.bind(null, id, f.id)} variant="ghost" confirm="Remove this file?">
                      Remove
                    </ActionButton>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">No files yet.</p>
            )}
            <ActionForm action={addKnowledge.bind(null, id)} submit="Add file" resetOnSuccess className="flex flex-col gap-3 border-t border-line pt-3">
              <Field label="File (.docx, .pdf, .txt, .md)" htmlFor="kfile">
                <input id="kfile" name="file" type="file" accept=".docx,.pdf,.txt,.md" required />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="source" value="claude_project" />
                From the Claude Project (GPT Vault)
              </label>
            </ActionForm>
          </Card>
          <Card title="Version history">
            <ul className="flex flex-col divide-y divide-line">
              {history.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-2 py-2 text-[0.9375rem]">
                  <span>
                    <strong>v{h.version}</strong> · <span className="text-muted">{showDate(h.created_at)}</span>
                    {h.id === builder.current_version_id && (
                      <Badge tone="success" className="ml-1.5">
                        Live
                      </Badge>
                    )}
                    <span className="block text-sm text-muted">{h.note || h.source}</span>
                  </span>
                  {h.id !== builder.current_version_id && (
                    <ActionButton action={rollbackBuilder.bind(null, id, h.id)} confirm={`Make v${h.version} live again?`}>
                      Roll back
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
