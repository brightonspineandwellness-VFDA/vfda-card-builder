import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Chat } from "@/components/builder/chat";
import { LabelChip } from "@/components/builder/label-chip";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { ButtonLink, Notice, PageHeader } from "@/components/ui";
import { loadClinicAccess } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { ensureInterview } from "@/lib/interviews";
import { createAdminClient } from "@/lib/supabase/server";

// Interview turns, reading uploads and building the card can take a while.
export const maxDuration = 300;

export default function BuilderPage({ params }: PageProps<"/doctor/b/[slug]">) {
  return (
    <SignedInPage area="Doctor">
      <Suspense fallback={<Loading />}>
        <Builder params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function Builder({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireRole("doctor");
  const { slug } = await params;
  if (!user.clinicId) notFound();
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, user.clinicId);
  const entry = loaded?.access.find((a) => a.builder.slug === slug);
  if (!loaded || !entry?.version) notFound();
  const crumbs = [{ label: "Your cards", href: "/doctor" }, { label: entry.builder.name }];

  if (entry.status === "locked") {
    return (
      <>
        <PageHeader title={entry.builder.name} breadcrumbs={crumbs} />
        <Notice tone="info" title="This card is locked">
          <p>{entry.waitingOn}.</p>
        </Notice>
        <ButtonLink href="/doctor" className="self-start">
          Back to your cards
        </ButtonLink>
      </>
    );
  }

  const interview = await ensureInterview(db, user.clinicId, entry, user.id);
  const sections = entry.version.sections;
  return (
    <>
      <PageHeader
        title={entry.builder.name}
        breadcrumbs={crumbs}
        badge={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
        description="This builder only covers this card. Questions about other cards go to their own builders."
      />
      {interview.status === "pushed" && (
        <Notice tone="success" title="This card is on your Trello board">
          <p>Answer more or change anything below, then push again to update the same card.</p>
        </Notice>
      )}
      <Chat
        slug={slug}
        welcome={entry.version.welcome}
        doctorName={user.fullName || "Doctor"}
        sections={sections}
        initial={{
          messages: interview.messages,
          sectionsDone: interview.sections_done,
          allDone: interview.sections_done.length >= sections.length,
          sopName: interview.sop_name,
        }}
        cardHref={`/doctor/b/${slug}/card`}
        hasCard={!!interview.card}
      />
    </>
  );
}
