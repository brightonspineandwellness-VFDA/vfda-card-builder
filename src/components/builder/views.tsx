import { notFound } from "next/navigation";
import { CardEditor } from "@/components/builder/card-editor";
import { KickoffEmailPanel } from "@/components/builder/kickoff-email-panel";
import { KICKOFF_EMAIL_SLUG, savedKickoffEmail } from "@/lib/kickoff-email";
import { Chat } from "@/components/builder/chat";
import { PlannerChat } from "@/components/builder/planner-chat";
import { CovertDashboard, ShadowView } from "@/components/builder/covert-dashboard";
import { LabelChip } from "@/components/builder/label-chip";
import { Button, ButtonLink, EmptyState, linkClass, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { loadClinicAccess, nextCore, parseKey, resolveEntry, runNoun, sopKey, sopTitle, stage1DoneOf, type BuilderAccess } from "@/lib/access";
import { ScriptsPanel } from "@/components/builder/scripts-panel";
import { SelfCheckForm } from "@/components/builder/self-check-form";
import { SELF_CHECKS } from "@/lib/proofs";
import { isChat, isCore, isExtra, isPlanner, isSafehouse } from "@/lib/builders";
import { pushSealedAction, reopenCardAction, requestClearanceAction, startSopAction } from "@/lib/interview-actions";
import { ensureInterview } from "@/lib/interviews";
import { canPushToTrello, findCardUrls, trelloConfigured } from "@/lib/trello";
import { COPIED_CARDS, getTemplate } from "@/lib/card-templates";
import { cardHash, QUALITY_RULES, qualityPassed } from "@/lib/quality";
import { createAdminClient } from "@/lib/supabase/server";
import { BRIEFINGS, fieldTrainingDone, getClinicSteps, isSealed, pdfKey, STAGE2_KEYS, stage2Open, stage2Step } from "@/lib/steps";
import { loadDeadDrop } from "@/lib/dead-drop";
import { clinicQuizzes } from "@/lib/quiz-app";
import { shadowPlan } from "@/lib/shadow";

// The doctor's three screens, shared by the doctor's own pages (base "/doctor")
// and VFDA's "view as doctor" pages (base "/admin/clinics/[id]/doctor-view").
// `asAdmin`: the viewer is VFDA, acting on this clinic's behalf.

type View = { clinicId: string; base: string; asAdmin?: boolean; editing?: boolean; testSent?: boolean };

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

// The doctor's dashboard: the covert ops design (components/builder/covert-dashboard.tsx).
export async function DoctorHomeView({ clinicId, base, asAdmin }: View & { doctorName?: string }) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  if (!loaded) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  const { clinic, access } = loaded;
  const [steps, deadDrop, quizzes] = await Promise.all([
    getClinicSteps(db, clinicId),
    loadDeadDrop(db, clinicId),
    // The quiz app finds this clinic's office by its doctors' emails.
    clinicQuizzes(db, clinicId),
  ]);
  // Dossier C's read steps link to their own card on the office's board (not just the board), while any is unread.
  const readCards: Record<string, string> = {};
  if (clinic.trello_board_id && trelloConfigured() && [...COPIED_CARDS].some((k) => !steps.has(k))) {
    try {
      const titles = new Map<string, string>();
      for (const k of COPIED_CARDS) {
        const t = await getTemplate(db, k);
        if (t) titles.set(k, t.name);
      }
      const urls = await findCardUrls(clinic.trello_board_id, [...titles.values()]);
      for (const [k, name] of titles) {
        const u = urls.get(name);
        if (u) readCards[k] = u;
      }
    } catch (e) {
      console.error("read card links:", e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <>
      {asAdmin && <AdminBanner clinicId={clinicId} clinicName={clinic.name} />}
      {trelloConfigured() && !clinic.trello_board_id && (
        <Notice tone="info" title="Your Trello board isn't linked yet">
          You can start building now. VFDA links your board before you push your first card to Trello.
        </Notice>
      )}
      {access.length === 0 ? (
        <EmptyState title="No cards yet">VFDA is setting up your builders.</EmptyState>
      ) : (
        <CovertDashboard clinicName={clinic.name} access={access} steps={steps} readCards={readCards} boardUrl={clinic.trello_board_id ? `https://trello.com/b/${clinic.trello_board_id}` : undefined} readinessUrl={process.env.READINESS_BOOKING_URL?.trim() || undefined} quizzes={quizzes} deadDrop={deadDrop.map((d) => ({ id: d.id, name: d.name, created_at: d.created_at }))} base={base} clinicId={asAdmin ? clinicId : undefined} needsCheck={new Set(access.filter((a) => a.status === "pushed" && (isCore(a.builder) || isExtra(a.builder)) && !qualityPassed(a.interview)).map((a) => a.builder.slug))} needsPush={new Set(clinic.trello_board_id ? access.filter((a) => a.status === "pushed" && (isCore(a.builder) || isExtra(a.builder)) && canPushToTrello(a.builder) && !a.interview?.trello_card_url).map((a) => a.builder.slug) : [])} />
      )}
    </>
  );
}

// Option B page header: back link, big title, one line under it, the card's label on the right.
function OptionBHeader({ back, title, sub, chip, actions }: { back: { href: string; label: string }; title: string; sub?: string; chip?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        <a href={back.href} className="text-sm font-semibold text-foreground no-underline hover:underline">
          ← {back.label}
        </a>
        <h1 className="text-[1.875rem] leading-[1.1] font-bold sm:text-[2.25rem]">{title}</h1>
        {sub && <span className="text-sm text-muted">{sub}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {chip}
        {actions}
      </div>
    </header>
  );
}

// "View my saved SOPs": every SOP this clinic has, newest first.
function SavedSops({ entry, base, clinicId, banner }: { entry: BuilderAccess; base: string; clinicId?: string; banner: React.ReactNode }) {
  const sops = [...entry.sops].sort((x, y) => y.seq - x.seq);
  const plan = isPlanner(entry.builder);
  const noun = runNoun(entry.builder);
  return (
    <>
      {banner}
      <PageHeader
        title={plan ? `Your saved plans: ${entry.builder.name}` : "Your saved SOPs"}
        breadcrumbs={[{ label: "Your cards", href: base }, { label: entry.builder.name }]}
        badge={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
        actions={
          entry.status !== "locked" && (
            <form action={startSopAction.bind(null, entry.builder.slug, clinicId, base)}>
              <Button type="submit" variant="primary">
                {plan ? "Start a new plan" : "Create a new SOP"}
              </Button>
            </form>
          )
        }
      />
      {sops.length === 0 ? (
        plan ? (
          <EmptyState title="No plans yet">Start your first monthly plan.</EmptyState>
        ) : (
          <EmptyState title="No SOPs yet">Create your first SOP to document a task in your office.</EmptyState>
        )
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
          {sops.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span>
                <a className={linkClass} href={`${base}/b/${sopKey(entry.builder.slug, i.seq)}`}>
                  {sopTitle(i, noun)}
                </a>
                <span className="block text-xs text-muted">Last updated {new Date(i.updated_at).toLocaleDateString("en-US", { timeZone: "America/New_York" })}</span>
              </span>
              <span className="flex items-center gap-3">
                <StatusBadge label={i.status === "pushed" ? "Done" : "In progress"} />
                {i.card && (
                  <a className={`${linkClass} text-sm`} href={`${base}/b/${sopKey(entry.builder.slug, i.seq)}/card`}>
                    {plan ? "Plan and PDF" : "Card and PDF"}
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

async function isRecentRequest(clinicId: string, slug: string) {
  const { data } = await createAdminClient().from("clinic_steps").select("done_at").eq("clinic_id", clinicId).eq("step_key", `clearance-req:${slug}`).maybeSingle();
  return !!data?.done_at && Date.now() - new Date(data.done_at as string).getTime() < 24 * 3600 * 1000;
}

// A cleared operation whose PDF the doctor downloaded: read-only for the doctor; VFDA sees it with a Reopen button.
// Sealed core card. The doctor gets the sealed page (Request clearance). In View as doctor, VFDA sees that same
// page (button shown, not sent) plus Reopen / Open it anyway; with ?edit=1 VFDA gets the builder with a warning.
async function SealedNotice({ entry, clinicId, base, asAdmin, slug, editing, testSent }: { entry: BuilderAccess; clinicId: string; base: string; asAdmin?: boolean; slug: string; editing?: boolean; testSent?: boolean }) {
  // A sealed operation whose chat and card were cleared (Reset chat) starts over: nothing to push or download.
  if (!isCore(entry.builder) || !entry.interview?.card || !(await isSealed(createAdminClient(), clinicId, entry.builder.slug))) return null;
  const reopen = (
    <form action={reopenCardAction.bind(null, entry.builder.slug, clinicId, `${base}/b/${slug}`)}>
      <button type="submit" className="rounded-full border border-line px-4 py-2 font-semibold hover:border-line-strong">
        Reopen for the doctor
      </button>
    </form>
  );
  if (asAdmin && editing)
    return (
      <Notice tone="warning" title="Locked for the doctor">
        <p>This operation is cleared and the doctor downloaded its PDF, so it&apos;s locked on their side. You can still edit it here.</p>
        <form action={reopenCardAction.bind(null, entry.builder.slug, clinicId, `${base}/b/${slug}`)}>
          <button type="submit" className="mt-2 rounded-full border border-line px-4 py-2 font-semibold hover:border-line-strong">
            Reopen for the doctor
          </button>
        </form>
      </Notice>
    );
  const requested = asAdmin ? !!testSent : await isRecentRequest(clinicId, entry.builder.slug);
  // Downloaded before it was pushed: let them push it now (Mission 02 needs every operation on Trello).
  const { data: board } = await createAdminClient().from("clinics").select("trello_board_id").eq("id", clinicId).single();
  const notOnTrello = !!board?.trello_board_id && canPushToTrello(entry.builder) && !entry.interview?.trello_card_url;
  // The next operation, so the doctor knows where to go after the PDF.
  const loadedAccess = await loadClinicAccess(createAdminClient(), clinicId);
  const next = loadedAccess ? nextCore(loadedAccess.access, entry.builder.id) : null;
  const nextOpen = next && next.status !== "locked" ? next : null;
  return (
    <>
      {notOnTrello && (
        <section className="rounded-md border px-6 py-5" style={{ background: "#0e1217", borderColor: "#ef4444" }}>
          <div style={{ fontFamily: "var(--font-mono-ops), monospace", fontSize: 13, letterSpacing: "0.14em", color: "#f87171" }}>ONE STEP LEFT · PUSH TO TRELLO</div>
          <p className="mt-2" style={{ fontSize: 15, lineHeight: 1.5 }}>This file isn&apos;t on your Trello board yet. Push it so your VA has it. Mission 02 opens when all seven are pushed and downloaded.</p>
          <form className="mt-4" action={pushSealedAction.bind(null, entry.builder.slug, `${base}/b/${slug}`, asAdmin ? clinicId : undefined)}>
            <button type="submit" className="rounded px-5 py-2.5" style={{ background: "#ef4444", color: "#12060a", fontFamily: "var(--font-mono-ops), monospace", fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" }}>
              PUSH TO TRELLO
            </button>
          </form>
        </section>
      )}
      <section className="rounded-md border px-6 py-6" style={{ background: "#0e1217", borderColor: "#22c55e" }}>
        <div style={{ fontFamily: "var(--font-mono-ops), monospace", fontSize: 13, letterSpacing: "0.14em", color: "#4ade80" }}>OPERATION CLEARED</div>
        <p className="mt-3" style={{ fontSize: 17, lineHeight: 1.5 }}>
          {nextOpen ? (
            <>
              Your field manual is ready. Next up: <strong>{nextOpen.builder.name}</strong>.
            </>
          ) : (
            "Your field manual is ready. Your next step is on your dashboard."
          )}
        </p>
        {nextOpen && (
          <div className="mt-4">
            <ButtonLink href={`${base}/b/${nextOpen.builder.slug}`} variant="primary">
              Start the next operation →
            </ButtonLink>
          </div>
        )}
        <p className="mt-4" style={{ fontSize: 15, lineHeight: 1.5, color: "#8b95a5" }}>Need a change? Request clearance from your VFDA Coach to reopen it.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {requested ? (
            <span className="rounded px-4 py-2.5" style={{ border: "1px solid #3a4350", color: "#c3cad6", fontFamily: "var(--font-mono-ops), monospace", fontSize: 13, letterSpacing: "0.08em" }}>
              {asAdmin ? "TEST SENT · CHECK SLACK" : "CLEARANCE REQUESTED · VFDA HAS BEEN NOTIFIED"}
            </span>
          ) : (
            <form action={requestClearanceAction.bind(null, entry.builder.slug, `${base}/b/${slug}`, asAdmin ? clinicId : undefined)}>
              <button type="submit" className="rounded px-5 py-2.5" style={{ background: "#ef4444", color: "#12060a", fontFamily: "var(--font-mono-ops), monospace", fontSize: 13, fontWeight: 600, letterSpacing: "0.08em" }}>
                REQUEST CLEARANCE
              </button>
            </form>
          )}
          <ButtonLink href={`${base}/b/${slug}/card/pdf`}>Download the field manual again</ButtonLink>
          <ButtonLink href={base}>Back to your dashboard</ButtonLink>
        </div>
      </section>
      {asAdmin && (
        <Notice tone="warning" title="VFDA only: this is what the doctor sees">
          <p>REQUEST CLEARANCE sends VFDA a Slack message with a link back here. Clicking it here sends a test, marked [TEST].</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {reopen}
            <ButtonLink href={`${base}/b/${slug}?edit=1`}>Open the builder anyway</ButtonLink>
          </div>
        </Notice>
      )}
    </>
  );
}

export async function BuilderView({ clinicId, base, asAdmin, editing, testSent, slug, userId, doctorName }: View & { slug: string; userId: string; doctorName: string }) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  const k = parseKey(decodeURIComponent(slug));
  const listOf = loaded?.access.find((a) => a.builder.repeatable && a.builder.slug === k?.slug && k?.seq === null);
  if (loaded && listOf) {
    if (listOf.status === "locked" && !(asAdmin && editing))
      return (
        <>
          {asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />}
          <Notice tone="info" title={`${listOf.builder.name} is locked`}>
            <p>{listOf.waitingOn}.</p>
          </Notice>
        {asAdmin && (
          <Notice tone="warning" title="VFDA only">
            <p>The doctor sees this card as locked. Unlock it on the clinic page, or open it anyway to look inside.</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <ButtonLink href={`/admin/clinics/${clinicId}`}>Clinic page</ButtonLink>
              <ButtonLink href={`${base}/b/${slug}?edit=1`}>Open it anyway</ButtonLink>
            </div>
          </Notice>
        )}
        </>
      );
    return (
      <SavedSops entry={listOf} base={base} clinicId={asAdmin ? clinicId : undefined} banner={asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />} />
    );
  }
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry?.version) notFound();
  const sop = entry.builder.repeatable && entry.interview ? entry.interview : null;
  const plan = isChat(entry.builder);
  const safehouse = isSafehouse(entry.builder);
  const noun = runNoun(entry.builder);
  const title = sop ? `${entry.builder.name}: ${sopTitle(sop, noun)}` : entry.builder.name;
  const crumbs = sop
    ? [{ label: "Your cards", href: base }, { label: plan ? "Saved plans" : "Saved SOPs", href: `${base}/b/${entry.builder.slug}` }, { label: sopTitle(sop, noun) }]
    : [{ label: "Your cards", href: base }, { label: title }];
  const banner = asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />;

  if (entry.status === "locked" && !(asAdmin && editing)) {
    return (
      <>
        {banner}
        <PageHeader title={title} breadcrumbs={crumbs} />
        <Notice tone="info" title="This card is locked">
          <p>{entry.waitingOn}.</p>
        </Notice>
        {asAdmin && (
          <Notice tone="warning" title="VFDA only">
            <p>The doctor sees this card as locked. Unlock it on the clinic page, or open it anyway to look inside.</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <ButtonLink href={`/admin/clinics/${clinicId}`}>Clinic page</ButtonLink>
              <ButtonLink href={`${base}/b/${slug}?edit=1`}>Open it anyway</ButtonLink>
            </div>
          </Notice>
        )}

        <ButtonLink href={base} className="self-start">
          Back to your cards
        </ButtonLink>
      </>
    );
  }

  const sealedNote = await SealedNotice({ entry, clinicId, base, asAdmin, slug, editing, testSent });
  if (sealedNote && !(asAdmin && editing))
    return (
      <>
        {asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />}
        <OptionBHeader back={{ href: base, label: "Your cards" }} title={entry.builder.name} sub="Operation cleared" chip={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />} />
        {sealedNote}
      </>
    );
  const interview = await ensureInterview(db, clinicId, entry, userId);
  const sections = entry.version.sections;
  if (plan)
    return (
      <>
        {banner}
        <OptionBHeader
          back={safehouse ? { href: `${base}#mission-02`, label: "Mission 02" } : { href: `${base}/b/${entry.builder.slug}`, label: "Saved plans" }}
          title={sop ? sopTitle(sop, noun) : entry.builder.name}
          sub={safehouse ? "Mission 02 · Build the safehouse · your chat saves as you go" : `${entry.builder.name} · one month per plan · your chat saves as you go`}
          chip={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
        />
        <PlannerChat
          slug={slug}
          clinicId={asAdmin ? clinicId : undefined}
          home={base}
          plannerName={entry.builder.name}
          welcome={entry.version.welcome}
          doctorName={doctorName}
          initial={{ messages: interview.messages, sectionsDone: interview.sections_done, allDone: false, sopName: interview.sop_name }}
          planHref={`${base}/b/${slug}/card`}
          hasPlan={!!interview.card}
          mode={safehouse ? "safehouse" : "planner"}
          trelloCard={safehouse && canPushToTrello(entry.builder)}
          proofHref={safehouse && stage2Step(slug)?.mode !== "coach" ? `${base}/proof/${entry.builder.slug}` : undefined}
          bookHref={safehouse && stage2Step(slug)?.mode === "coach" ? process.env.READINESS_BOOKING_URL?.trim() || "" : undefined}
          sidebarTop={
            entry.builder.slug === "s2-scripts" ? (
              <ScriptsPanel
                clinicId={asAdmin ? clinicId : undefined}
                base={base}
                phoneUrl={process.env.VFDA_PHONE_SCRIPTS_URL?.trim() || undefined}
                outboundUrl={process.env.VFDA_OUTBOUND_SCRIPTS_URL?.trim() || undefined}
                textUrl={process.env.VFDA_TEXT_SCRIPTS_URL?.trim() || undefined}
                uploaded={(await loadDeadDrop(createAdminClient(), clinicId)).length}
              />
            ) : undefined
          }
        />
      </>
    );
  return (
    <>
      {banner}
      <OptionBHeader
        back={sop ? { href: `${base}/b/${entry.builder.slug}`, label: "Saved SOPs" } : { href: base, label: "Your cards" }}
        title={sop ? sopTitle(sop) : entry.builder.name}
        sub={
          sop
            ? "Office-Specific SOP Architect · one SOP per interview · your answers save as you go"
            : "This builder only covers this card · your answers save as you go"
        }
        chip={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
      />
      {sealedNote}
      {interview.status === "pushed" && !sealedNote && (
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
        pushStep={canPushToTrello(entry.builder)}
      />
    </>
  );
}

export async function CardPageView({ clinicId, base, asAdmin, editing, testSent, slug }: View & { slug: string }) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry?.version) notFound();
  const sop = entry.builder.repeatable && entry.interview ? entry.interview : null;
  const plan = isChat(entry.builder);
  const safehouse = isSafehouse(entry.builder);
  const trelloCard = safehouse && canPushToTrello(entry.builder);
  const noun = runNoun(entry.builder);
  const name = sop ? `${entry.builder.name}: ${sopTitle(sop, noun)}` : entry.builder.name;
  const crumbs = [{ label: "Your cards", href: base }, { label: name, href: `${base}/b/${slug}` }, { label: plan ? "Plan" : "Card" }];
  if ((entry.status === "locked" && !(asAdmin && editing)) || !entry.interview) {
    return (
      <>
        <PageHeader title="Card" breadcrumbs={crumbs} />
        <Notice tone="info">
          <p>{entry.status === "locked" && !(asAdmin && editing) ? entry.waitingOn : "Start the interview first."}</p>
        </Notice>
        <ButtonLink href={base} className="self-start">
          Back to your cards
        </ButtonLink>
      </>
    );
  }
  const sealedNote = await SealedNotice({ entry, clinicId, base, asAdmin, slug, editing, testSent });
  // Mission 02 setup guides end with a self-check: the page points the doctor to it, and shows when it's ticked.
  const selfCheck = safehouse && !!SELF_CHECKS[slug] && stage2Step(slug)?.mode === "debrief";
  // A-3 (coach step): no checklist; it ends with booking the live install, and VFDA ticks it.
  const coachStep = safehouse && stage2Step(slug)?.mode === "coach";
  const doneSteps = safehouse ? await getClinicSteps(db, clinicId) : null;
  const selfCheckDone = selfCheck || coachStep ? !!doneSteps?.has(slug) : false;
  const pdfDone = !!doneSteps?.has(pdfKey(slug));
  if (sealedNote && !(asAdmin && editing))
    return (
      <>
        {asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />}
        <OptionBHeader back={{ href: base, label: "Your cards" }} title={entry.builder.card_title} sub="Operation cleared" chip={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />} />
        {sealedNote}
      </>
    );
  return (
    <>
      {asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />}
      {sealedNote}
      <OptionBHeader
        back={{ href: `${base}/b/${slug}`, label: plan ? "Back to the chat" : "Back to the interview" }}
        title={sop ? sopTitle(sop, noun) : entry.builder.card_title}
        sub={trelloCard ? "Review your card, push it to your Trello board, download the PDF, then tick your checklist." : safehouse && stage2Step(slug)?.mode === "coach" ? "Review your setup guide, download the PDF, do the prep, then book your live install with VFDA." : safehouse ? "Review your setup guide, download the PDF, follow it, then tick your checklist." : plan ? "Review and edit your plan, then download your PDF." : "Review and edit your card, then Check & finish and download your PDF."}
        chip={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />}
      />
      <CardEditor
        slug={slug}
        clinicId={asAdmin ? clinicId : undefined}
        home={base}
        initial={entry.interview.card}
        boardName={loaded.clinic.trello_board_name}
        defaultList={entry.builder.default_list}
        pushedUrl={entry.interview.trello_card_url}
        pushEnabled={canPushToTrello(entry.builder)}
        done={entry.interview.status === "pushed"}
        pdfHref={`${base}/b/${slug}/card/pdf`}
        passed={qualityPassed(entry.interview)}
        lastCheck={
          entry.interview.quality &&
          !entry.interview.quality.passed &&
          entry.interview.quality.rules === QUALITY_RULES &&
          entry.interview.card &&
          entry.interview.quality.card_hash === cardHash(entry.interview.card)
            ? entry.interview.quality
            : null
        }
        interviewHref={`${base}/b/${slug}`}
        isAdmin={!!asAdmin}
        planner={plan}
        noun={trelloCard ? "Trello card" : safehouse ? "setup guide" : "plan"}
        finished={qualityPassed(entry.interview) ? entry.interview.quality : null}
        selfCheckHref={selfCheck ? `${base}/proof/${slug}` : undefined}
        selfCheckDone={selfCheckDone}
        coach={coachStep}
        pdfDone={pdfDone}
        bookHref={coachStep ? process.env.READINESS_BOOKING_URL?.trim() || undefined : undefined}
      />
      {entry.builder.slug === KICKOFF_EMAIL_SLUG && !!entry.interview.card && (
        <KickoffEmailPanel slug={slug} clinicId={asAdmin ? clinicId : undefined} initial={savedKickoffEmail(entry.interview.messages)} downloadHref={`${base}/welcome-email`} />
      )}
    </>
  );
}

// Shadow: the VA's first 30 days (Monthly ops). Opens when field training is done.
export async function ShadowPageView({ clinicId, base, asAdmin }: View) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  if (!loaded) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  const [steps, quizzes] = await Promise.all([getClinicSteps(db, clinicId), clinicQuizzes(db, clinicId)]);
  // The VA with a training program (the first one, when an office has several). Writes this office's drills and
  // briefings on the first visit (kept after), so each sheet opens quickly.
  const va = quizzes.find((v) => v.program?.sessions.length);
  await shadowPlan(db, clinicId, loaded.clinic.name, va);
  const briefings = BRIEFINGS.map((b) => ({ number: b.number, week: b.week, before: b.drills[0], pdf: `${base}/shadow/briefing/${b.number}` }));
  return (
    <>
      {asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />}
      <ShadowView clinicName={loaded.clinic.name} steps={steps} base={base} clinicId={asAdmin ? clinicId : undefined} open={fieldTrainingDone(quizzes)} briefings={briefings} />
    </>
  );
}

// C-4's saved welcome email, if it was written (kept with the chat as an "email" entry).

// After a Mission 02 self-check: where the doctor goes next, so the "Done" page never dead-ends.
function NextStep({ stepKey, base, access }: { stepKey: string; base: string; access: BuilderAccess[] }) {
  const nextKey = STAGE2_KEYS[STAGE2_KEYS.indexOf(stepKey) + 1];
  const next = nextKey ? stage2Step(nextKey) : null;
  const debrief = next?.mode === "debrief" || next?.mode === "coach" ? access.find((a) => a.builder.slug === next.key) : undefined;
  const href = debrief ? `${base}/b/${debrief.builder.slug}` : `${base}#mission-02`;
  return (
    <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <span className="text-sm font-semibold">{next ? `Next up: ${next.name}` : "Next up: your final interview with Dr. Matt"}</span>
      <span className="text-sm text-muted">
        {next ? (next.mode === "read" ? "It's on your dashboard: open the card, read it, then tick it." : "It's open now.") : "Book it from your dashboard. Mission 03 opens after it."}
      </span>
      <div>
        <ButtonLink href={href} variant="primary">
          {debrief ? "Start the next step →" : "Go to your dashboard →"}
        </ButtonLink>
      </div>
    </section>
  );
}

// Mission 02 self-check: the step's sign-off list, ticked by the doctor once it's really set up.
export async function ProofPageView({ clinicId, base, asAdmin, stepKey }: View & { stepKey: string }) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  if (!loaded) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  const step = stage2Step(stepKey);
  const check = SELF_CHECKS[stepKey];
  if (!step || step.mode !== "debrief" || !check) notFound();
  const done = await getClinicSteps(db, clinicId);
  const open = stage2Open(stepKey, stage1DoneOf(loaded.clinic, loaded.access, done), done);
  const debrief = loaded.access.find((a) => a.builder.slug === stepKey);
  const back = `${base}#mission-02`;
  const banner = asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />;
  const header = <OptionBHeader back={{ href: back, label: "Mission 02" }} title={`Self-check: ${step.name}`} sub={step.real} />;
  if (done.has(stepKey))
    return (
      <>
        {banner}
        {header}
        <Notice tone="success" title="Done">
          <p>This step is complete. Your VFDA coach goes over it with you in your final interview with Dr. Matt before you hire.</p>
        </Notice>
        <NextStep stepKey={stepKey} base={base} access={loaded.access} />
      </>
    );
  if (!open || !debrief?.interview?.card)
    return (
      <>
        {banner}
        {header}
        <Notice tone="info" title={!open ? "This step isn't open yet" : "Finish the debrief first"}>
          <p>{!open ? (debrief?.waitingOn ?? "It opens when the step before it is done.") : "Do the debrief and build your setup PDF, then come back here to tick your self-check."}</p>
          {open && debrief && (
            <p className="mt-2">
              <a className={linkClass} href={`${base}/b/${debrief.builder.slug}`}>
                Open the debrief
              </a>
            </p>
          )}
        </Notice>
      </>
    );
  return (
    <>
      {banner}
      {header}
      <Notice tone="info" title="This checklist opens your next step">
        <p>
          Tick each item once it&apos;s really done in your office. When all of them are ticked, press <strong>Done: open the next step</strong>. Not
          finished yet? Use your setup PDF, then come back: you&apos;ll find this page under <strong>Tick your checklist</strong> on your dashboard. Stuck on an
          item? Ask your VFDA coach in Slack.
        </p>
      </Notice>
      <p className="text-muted">{check.intro}</p>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a className={linkClass} href={`${base}/b/${debrief.builder.slug}/card`}>
          Review your setup PDF
        </a>
        <a className={linkClass} href={`${base}/b/${debrief.builder.slug}`}>
          Back to the debrief chat
        </a>
      </p>
      <SelfCheckForm stepKey={stepKey} clinicId={asAdmin ? clinicId : undefined} items={check.items} back={back} />
    </>
  );
}
