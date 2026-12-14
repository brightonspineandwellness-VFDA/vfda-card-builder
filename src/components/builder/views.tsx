import { notFound } from "next/navigation";
import { CardEditor } from "@/components/builder/card-editor";
import { Chat } from "@/components/builder/chat";
import { LabelChip } from "@/components/builder/label-chip";
import { Button, ButtonLink, EmptyState, linkClass, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { loadClinicAccess, parseKey, resolveEntry, sopKey, sopTitle, statusLabel, type BuilderAccess } from "@/lib/access";
import { startSopAction } from "@/lib/interview-actions";
import { ensureInterview } from "@/lib/interviews";
import { trelloPushEnabled } from "@/lib/trello";
import { cardHash, qualityPassed } from "@/lib/quality";
import { createAdminClient } from "@/lib/supabase/server";

// The doctor's three screens, shared by the doctor's own pages (base "/doctor")
// and VFDA's "view as doctor" pages (base "/admin/clinics/[id]/doctor-view").
// `asAdmin`: the viewer is VFDA, acting on this clinic's behalf.

type View = { clinicId: string; base: string; asAdmin?: boolean };

function AdminBanner({ clinicId, clinicName }: { clinicId: string; clinicName: string }) {
  return (
    <Notice tone="warning" title={`Viewing as ${clinicName}'s doctor`}>
      <p>
        This is exactly what the doctor sees, including locked cards. Anything you send, upload or push here is saved to this clinic&apos;s interview
        and board. <a href={`/admin/clinics/${clinicId}`} className="font-medium text-primary underline">Back to the clinic</a>
      </p>
    </Notice>
  );
}

export async function DoctorHomeView({ clinicId, base, asAdmin }: View) {
  const loaded = await loadClinicAccess(createAdminClient(), clinicId);
  if (!loaded) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  const { clinic, access } = loaded;
  const core = access.filter((a) => !a.builder.repeatable);
  const done = core.filter((a) => a.status === "pushed").length;
  return (
    <>
      {asAdmin && <AdminBanner clinicId={clinicId} clinicName={clinic.name} />}
      <PageHeader title="Build your VA's training cards" description={`${clinic.name} · ${done} of ${core.length} cards done`} />
      <p className="max-w-3xl text-muted">
        Each builder interviews you about one card only. Upload your existing SOP if you have one and it&apos;s matched to the VFDA standard. When a card
        is done, download it as a PDF with your VFDA branding and mark it done to open the next one.
      </p>
      {trelloPushEnabled() && !clinic.trello_board_id && (
        <Notice tone="info" title="Your Trello board isn't linked yet">
          You can start building now. VFDA links your board before you push your first card.
        </Notice>
      )}
      {access.length === 0 ? (
        <EmptyState title="No cards yet">VFDA is setting up your builders.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {access.map((a) =>
            a.builder.repeatable ? (
              <RepeatableCard key={a.builder.id} a={a} base={base} clinicId={asAdmin ? clinicId : undefined} />
            ) : (
            <li key={a.builder.id} className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <LabelChip color={a.builder.label_color} name={a.builder.label_name} />
                <StatusBadge label={statusLabel(a)} />
              </div>
              <h2 className="text-base leading-snug">{a.builder.name}</h2>
              <p className="text-sm text-muted">{a.version?.blurb}</p>
              <div className="mt-auto pt-1">
                {a.status === "locked" ? (
                  <p className="rounded-[var(--radius-control)] bg-surface-muted px-3 py-2.5 text-center text-sm text-muted">{a.waitingOn}</p>
                ) : (
                  <ButtonLink href={`${base}/b/${a.builder.slug}`} variant={a.status === "pushed" ? "secondary" : "primary"} className="w-full">
                    {a.status === "pushed" ? "Review or update" : a.status === "in_progress" ? "Continue" : "Start interview"}
                  </ButtonLink>
                )}
              </div>
            </li>
            ),
          )}
        </ul>
      )}
    </>
  );
}

// The Office-Specific SOP Architect on the cards page: same card as the others,
// with "Create a new SOP" and a link to the clinic's saved SOPs.
function RepeatableCard({ a, base, clinicId }: { a: BuilderAccess; base: string; clinicId?: string }) {
  return (
    <li className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(16,24,40,0.06)]">
      <div className="flex items-center justify-between gap-2">
        <LabelChip color={a.builder.label_color} name={a.builder.label_name} />
        {a.status === "locked" ? <StatusBadge label="Locked" /> : <span className="text-sm text-primary">Always available</span>}
      </div>
      <h2 className="text-base leading-snug">{a.builder.name}</h2>
      <p className="text-sm text-muted">{a.version?.blurb}</p>
      <div className="mt-auto flex flex-col gap-2 pt-1">
        {a.status === "locked" ? (
          <p className="rounded-[var(--radius-control)] bg-surface-muted px-3 py-2.5 text-center text-sm text-muted">{a.waitingOn}</p>
        ) : (
          <>
            <form action={startSopAction.bind(null, a.builder.slug, clinicId, base)}>
              <Button type="submit" variant="primary" className="w-full">
                Create a new SOP
              </Button>
            </form>
            <a href={`${base}/b/${a.builder.slug}`} className={`${linkClass} text-center text-sm`}>
              View my saved SOPs
            </a>
          </>
        )}
      </div>
    </li>
  );
}

// "View my saved SOPs": every SOP this clinic has, newest first.
function SavedSops({ entry, base, clinicId, banner }: { entry: BuilderAccess; base: string; clinicId?: string; banner: React.ReactNode }) {
  const sops = [...entry.sops].sort((x, y) => y.seq - x.seq);
  return (
    <>
      {banner}
      <PageHeader
        title="Your saved SOPs"
        breadcrumbs={[{ label: "Your cards", href: base }, { label: entry.builder.name }]}
        badge={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
        actions={
          entry.status !== "locked" && (
            <form action={startSopAction.bind(null, entry.builder.slug, clinicId, base)}>
              <Button type="submit" variant="primary">
                Create a new SOP
              </Button>
            </form>
          )
        }
      />
      {sops.length === 0 ? (
        <EmptyState title="No SOPs yet">Create your first SOP to document a task in your office.</EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
          {sops.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span>
                <a className={linkClass} href={`${base}/b/${sopKey(entry.builder.slug, i.seq)}`}>
                  {sopTitle(i)}
                </a>
                <span className="block text-xs text-muted">Last updated {new Date(i.updated_at).toLocaleDateString("en-US", { timeZone: "America/New_York" })}</span>
              </span>
              <span className="flex items-center gap-3">
                <StatusBadge label={i.status === "pushed" ? "Done" : "In progress"} />
                {i.card && (
                  <a className={`${linkClass} text-sm`} href={`${base}/b/${sopKey(entry.builder.slug, i.seq)}/card`}>
                    Card and PDF
                  </a>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export async function BuilderView({ clinicId, base, asAdmin, slug, userId, doctorName }: View & { slug: string; userId: string; doctorName: string }) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  const k = parseKey(decodeURIComponent(slug));
  const listOf = loaded?.access.find((a) => a.builder.repeatable && a.builder.slug === k?.slug && k?.seq === null);
  if (loaded && listOf) {
    if (listOf.status === "locked" && !asAdmin) notFound();
    return (
      <SavedSops entry={listOf} base={base} clinicId={asAdmin ? clinicId : undefined} banner={asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />} />
    );
  }
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry?.version) notFound();
  const sop = entry.builder.repeatable && entry.interview ? entry.interview : null;
  const title = sop ? `${entry.builder.name}: ${sopTitle(sop)}` : entry.builder.name;
  const crumbs = sop
    ? [{ label: "Your cards", href: base }, { label: "Saved SOPs", href: `${base}/b/${entry.builder.slug}` }, { label: sopTitle(sop) }]
    : [{ label: "Your cards", href: base }, { label: title }];
  const banner = asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />;

  if (entry.status === "locked" && !asAdmin) {
    return (
      <>
        <PageHeader title={title} breadcrumbs={crumbs} />
        <Notice tone="info" title="This card is locked">
          <p>{entry.waitingOn}.</p>
        </Notice>
        <ButtonLink href={base} className="self-start">
          Back to your cards
        </ButtonLink>
      </>
    );
  }

  const interview = await ensureInterview(db, clinicId, entry, userId);
  const sections = entry.version.sections;
  return (
    <>
      {banner}
      <PageHeader
        title={title}
        breadcrumbs={crumbs}
        badge={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
        description={
          sop
            ? "One SOP per interview. Your seven core cards have their own builders; start another SOP from your cards page."
            : "This builder only covers this card. Questions about other cards go to their own builders."
        }
      />
      {interview.status === "pushed" && (
        <Notice tone="success" title={interview.trello_card_url ? "This card is on your Trello board" : "This card is done"}>
          <p>
            {interview.trello_card_url
              ? "Answer more or change anything below, then push again to update the same card."
              : "Answer more or change anything below, then rebuild the card and download a new PDF."}
          </p>
        </Notice>
      )}
      <Chat
        slug={slug}
        clinicId={asAdmin ? clinicId : undefined}
        home={base}
        welcome={entry.version.welcome}
        doctorName={doctorName}
        sections={sections}
        initial={{
          messages: interview.messages,
          sectionsDone: interview.sections_done,
          allDone: interview.sections_done.length >= sections.length,
          sopName: interview.sop_name,
        }}
        cardHref={`${base}/b/${slug}/card`}
        hasCard={!!interview.card}
      />
    </>
  );
}

export async function CardPageView({ clinicId, base, asAdmin, slug }: View & { slug: string }) {
  const loaded = await loadClinicAccess(createAdminClient(), clinicId);
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry?.version) notFound();
  const sop = entry.builder.repeatable && entry.interview ? entry.interview : null;
  const name = sop ? `${entry.builder.name}: ${sopTitle(sop)}` : entry.builder.name;
  const crumbs = [{ label: "Your cards", href: base }, { label: name, href: `${base}/b/${slug}` }, { label: "Card" }];
  if ((entry.status === "locked" && !asAdmin) || !entry.interview) {
    return (
      <>
        <PageHeader title="Card" breadcrumbs={crumbs} />
        <Notice tone="info">
          <p>{entry.status === "locked" && !asAdmin ? entry.waitingOn : "Start the interview first."}</p>
        </Notice>
        <ButtonLink href={base} className="self-start">
          Back to your cards
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      {asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />}
      <PageHeader
        title={sop ? sopTitle(sop) : entry.builder.card_title}
        breadcrumbs={crumbs}
        badge={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
        description="Review and edit your card, then download it as a PDF."
        actions={<ButtonLink href={`${base}/b/${slug}`}>← Back to interview</ButtonLink>}
      />
      <CardEditor
        slug={slug}
        clinicId={asAdmin ? clinicId : undefined}
        home={base}
        initial={entry.interview.card}
        boardName={loaded.clinic.trello_board_name}
        defaultList={entry.builder.default_list}
        pushedUrl={entry.interview.trello_card_url}
        pushEnabled={trelloPushEnabled()}
        done={entry.interview.status === "pushed"}
        pdfHref={`${base}/b/${slug}/card/pdf`}
        passed={qualityPassed(entry.interview)}
        lastCheck={
          entry.interview.quality && !entry.interview.quality.passed && entry.interview.card && entry.interview.quality.card_hash === cardHash(entry.interview.card)
            ? entry.interview.quality
            : null
        }
        interviewHref={`${base}/b/${slug}`}
        isAdmin={!!asAdmin}
      />
    </>
  );
}
