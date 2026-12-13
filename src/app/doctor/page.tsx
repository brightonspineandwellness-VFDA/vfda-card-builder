import { Suspense } from "react";
import { LabelChip } from "@/components/builder/label-chip";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { ButtonLink, EmptyState, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { loadClinicAccess, STATUS_LABEL } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

export default function DoctorPage() {
  return (
    <SignedInPage area="Doctor">
      <Suspense fallback={<Loading />}>
        <DoctorHome />
      </Suspense>
    </SignedInPage>
  );
}

async function DoctorHome() {
  const user = await requireRole("doctor");
  const loaded = user.clinicId ? await loadClinicAccess(createAdminClient(), user.clinicId) : null;
  if (!loaded) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  const { clinic, access } = loaded;
  const done = access.filter((a) => a.status === "pushed").length;

  return (
    <>
      <PageHeader
        title="Build your VA's training cards"
        description={`${clinic.name} · ${done} of ${access.length} cards on your Trello board`}
      />
      <p className="max-w-3xl text-muted">
        Each builder interviews you about one card only. Upload your existing SOP if you have one and it&apos;s matched to the VFDA
        standard. When a card is done, push it straight to your Trello board.
      </p>
      {!clinic.trello_board_id && (
        <Notice tone="info" title="Your Trello board isn't linked yet">
          You can start building now. VFDA links your board before you push your first card.
        </Notice>
      )}
      {access.length === 0 ? (
        <EmptyState title="No cards yet">VFDA is setting up your builders.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {access.map((a) => (
            <li
              key={a.builder.id}
              className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(16,24,40,0.06)]"
            >
              <div className="flex items-center justify-between gap-2">
                <LabelChip color={a.builder.label_color} name={a.builder.label_name} />
                <StatusBadge label={STATUS_LABEL[a.status]} />
              </div>
              <h2 className="text-base leading-snug">{a.builder.name}</h2>
              <p className="text-sm text-muted">{a.version?.blurb}</p>
              <div className="mt-auto pt-1">
                {a.status === "locked" ? (
                  <p className="rounded-[var(--radius-control)] bg-surface-muted px-3 py-2.5 text-center text-sm text-muted">{a.waitingOn}</p>
                ) : (
                  <ButtonLink href={`/doctor/b/${a.builder.slug}`} variant={a.status === "pushed" ? "secondary" : "primary"} className="w-full">
                    {a.status === "pushed" ? "Review or update" : a.status === "in_progress" ? "Continue" : "Start interview"}
                  </ButtonLink>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
