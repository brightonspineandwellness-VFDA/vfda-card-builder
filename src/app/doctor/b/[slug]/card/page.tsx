import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardEditor } from "@/components/builder/card-editor";
import { LabelChip } from "@/components/builder/label-chip";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { ButtonLink, Notice, PageHeader } from "@/components/ui";
import { loadClinicAccess } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

// Interview turns, reading uploads and building the card can take a while.
export const maxDuration = 300;

export default function CardPage({ params }: PageProps<"/doctor/b/[slug]/card">) {
  return (
    <SignedInPage area="Doctor">
      <Suspense fallback={<Loading />}>
        <CardView params={params} />
      </Suspense>
    </SignedInPage>
  );
}

async function CardView({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireRole("doctor");
  const { slug } = await params;
  if (!user.clinicId) notFound();
  const loaded = await loadClinicAccess(createAdminClient(), user.clinicId);
  const entry = loaded?.access.find((a) => a.builder.slug === slug);
  if (!loaded || !entry?.version) notFound();
  const crumbs = [
    { label: "Your cards", href: "/doctor" },
    { label: entry.builder.name, href: `/doctor/b/${slug}` },
    { label: "Card" },
  ];
  if (entry.status === "locked" || !entry.interview) {
    return (
      <>
        <PageHeader title="Card" breadcrumbs={crumbs} />
        <Notice tone="info">
          <p>{entry.status === "locked" ? entry.waitingOn : "Start the interview first."}</p>
        </Notice>
        <ButtonLink href="/doctor" className="self-start">
          Back to your cards
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title={entry.builder.card_title}
        breadcrumbs={crumbs}
        badge={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
        description="Review and edit your card, then push it to your Trello board."
        actions={<ButtonLink href={`/doctor/b/${slug}`}>← Back to interview</ButtonLink>}
      />
      <CardEditor
        slug={slug}
        initial={entry.interview.card}
        boardName={loaded.clinic.trello_board_name}
        defaultList={entry.builder.default_list}
        pushedUrl={entry.interview.trello_card_url}
      />
    </>
  );
}
