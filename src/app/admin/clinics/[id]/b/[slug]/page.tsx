import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LabelChip } from "@/components/builder/label-chip";
import { RichText } from "@/components/rich-text";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { qualityPassed } from "@/lib/quality";
import { loadClinicAccess, resolveEntry, runNoun, sopTitle, statusLabel } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Read-only: the doctor's interview and the card, for VFDA's quality check.
export default function AdminInterviewPage({ params }: PageProps<"/admin/clinics/[id]/b/[slug]">) {
  return (
    <SignedInPage area="VFDA admin">
      <Suspense fallback={<Loading />}>
        <View params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function View({ params }: { params: Promise<{ id: string; slug: string }> }) {
  await requireRole("vfda_admin");
  const { id, slug } = await params;
  if (!UUID.test(id)) notFound();
  const loaded = await loadClinicAccess(createAdminClient(), id);
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry) notFound();
  const i = entry.interview;
  const name = entry.builder.repeatable && i ? `${entry.builder.name}: ${sopTitle(i, runNoun(entry.builder))}` : entry.builder.name;
  return (
    <>
      <PageHeader
        title={name}
        badge={<StatusBadge label={statusLabel(entry)} />}
        breadcrumbs={[{ label: "Clinics", href: "/admin" }, { label: loaded.clinic.name, href: `/admin/clinics/${id}` }, { label: name }]}
        description={i?.sop_name ? `Uploaded doc: ${i.sop_name}` : undefined}
      />
      {!i ? (
        <EmptyState title="Not started" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Interview">
            <div className="flex flex-col gap-2.5">
              {i.messages.map((m, n) => (
                <div
                  key={n}
                  className={`rounded-lg border px-3 py-2 text-[0.9375rem] ${m.role === "user" ? "border-primary/30 bg-primary-soft" : m.kind === "redirect" ? "border-warning/50 bg-warning-soft" : "border-line bg-surface-muted"}`}
                >
                  <p className="mb-1 text-xs font-semibold text-muted">{m.role === "user" ? "Doctor" : m.kind === "redirect" ? "Builder (scope redirect)" : "Builder"}</p>
                  <RichText text={m.text} />
                </div>
              ))}
            </div>
          </Card>
          <Card
            title="Card"
            actions={
              <span className="flex gap-3">
                {i.card && (
                  <a href={`/admin/clinics/${id}/doctor-view/b/${slug}/card/pdf`} className="text-sm font-medium text-primary underline">
                    Download PDF
                  </a>
                )}
                {i.trello_card_url && (
                  <a href={i.trello_card_url} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary underline">
                    Open in Trello ↗
                  </a>
                )}
              </span>
            }
          >
            {i.card ? (
              <>
                <span className="flex items-center gap-2">
                  <LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />
                  <strong>{i.card.title}</strong>
                </span>
                <pre className="whitespace-pre-wrap rounded bg-surface-muted p-3 font-sans text-sm">{i.card.description}</pre>
                {i.card.checklists.map((c, n) => (
                  <div key={n}>
                    <h3>{c.name}</h3>
                    <ul className="mt-1 list-disc pl-5 text-[0.9375rem]">
                      {c.items.map((it, k) => (
                        <li key={k}>{it}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </>
            ) : (
              <p className="text-muted">Not built yet.</p>
            )}
          </Card>
          {i.quality && (
            <Card title="Completeness check">
              <p className="text-sm">
                <strong>
                  {qualityPassed(i) ? (i.quality.overridden_by ? `Finished by ${i.quality.overridden_by} without passing` : "Passed") : i.quality.passed ? "Passed an earlier version; card changed since" : "Not passed"}
                </strong>{" "}
                · {new Date(i.quality.at).toLocaleString("en-US", { timeZone: "America/New_York" })}
              </p>
              <p className="text-sm">{i.quality.summary}</p>
              {(i.quality.issues.length > 0 || i.quality.invented.length > 0 || (i.quality.critical?.length ?? 0) > 0) && (
                <ul className="list-disc pl-5 text-sm">
                  {i.quality.issues.map((q, n) => (
                    <li key={n}>
                      <strong>{q.section}:</strong> {q.problem}
                    </li>
                  ))}
                  {(i.quality.critical ?? []).map((x, n) => (
                    <li key={`crit${n}`} className="text-danger">
                      <strong>Critical gap:</strong> {x}
                    </li>
                  ))}
                  {i.quality.invented.map((x, n) => (
                    <li key={`inv${n}`}>Not from the doctor&apos;s answers: &quot;{x}&quot;</li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      )}
    </>
  );
}
