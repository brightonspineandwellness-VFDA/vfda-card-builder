import { notFound } from "next/navigation";
import { CardEditor } from "@/components/builder/card-editor";
import { Chat } from "@/components/builder/chat";
import { PlannerChat } from "@/components/builder/planner-chat";
import { CovertDashboard, ShadowView } from "@/components/builder/covert-dashboard";
import { LabelChip } from "@/components/builder/label-chip";
import { Button, ButtonLink, EmptyState, linkClass, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { loadClinicAccess, parseKey, resolveEntry, runNoun, sopKey, sopTitle, stage1DoneOf, type BuilderAccess } from "@/lib/access";
import { ProofForm } from "@/components/builder/proof-form";
import { latestProofs, PROOF } from "@/lib/proofs";
import { isChat, isCore, isExtra, isPlanner, isSafehouse } from "@/lib/builders";
import { pushSealedAction, reopenCardAction, requestClearanceAction, startSopAction } from "@/lib/interview-actions";
import { ensureInterview } from "@/lib/interviews";
import { canPushToTrello, trelloConfigured } from "@/lib/trello";
import { cardHash, QUALITY_RULES, qualityPassed } from "@/lib/quality";
import { createAdminClient } from "@/lib/supabase/server";
import { BRIEFINGS, fieldTrainingDone, getClinicSteps, isSealed, stage2Open, stage2Step } from "@/lib/steps";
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
  const [steps, deadDrop, quizzes, proofs] = await Promise.all([
    getClinicSteps(db, clinicId),
    loadDeadDrop(db, clinicId),
    // The quiz app finds this clinic's office by its doctors' emails.
    clinicQuizzes(db, clinicId),
    latestProofs(db, clinicId),
  ]);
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
        <CovertDashboard clinicName={clinic.name} access={access} steps={steps} boardUrl={clinic.trello_board_id ? `https://trello.com/b/${clinic.trello_board_id}` : undefined} proofStatus={new Map([...proofs].map(([k, p]) => [k, p.status]))} quizzes={quizzes} deadDrop={deadDrop.map((d) => ({ id: d.id, name: d.name, created_at: d.created_at }))} base={base} clinicId={asAdmin ? clinicId : undefined} needsCheck={new Set(access.filter((a) => a.status === "pushed" && (isCore(a.builder) || isExtra(a.builder)) && !qualityPassed(a.interview)).map((a) => a.builder.slug))} needsPush={new Set(clinic.trello_board_id ? access.filter((a) => a.status === "pushed" && (isCore(a.builder) || isExtra(a.builder)) && canPushToTrello(a.builder) && !a.interview?.trello_card_url).map((a) => a.builder.slug) : [])} />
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
  if (!isCore(entry.builder) || !(await isSealed(createAdminClient(), clinicId, entry.builder.slug))) return null;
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
        <div style={{ fontFamily: "var(--font-mono-ops), monospace", fontSize: 13, letterSpacing: "0.14em", color: "#4ade80" }}>OPERATION CLEARED · FILE SEALED</div>
        <p className="mt-3" style={{ fontSize: 17, lineHeight: 1.5 }}>Your field manual has been issued, so this file is now sealed to protect the record.</p>
        <p className="mt-1" style={{ fontSize: 15, lineHeight: 1.5, color: "#8b95a5" }}>Need a change? Request clearance from your VFDA Coach to reopen it.</p>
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
        <OptionBHeader back={{ href: base, label: "Your cards" }} title={entry.builder.name} sub="Operation cleared · file sealed" chip={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />} />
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
          proofHref={safehouse ? `${base}/proof/${entry.builder.slug}` : undefined}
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
      />
    </>
  );
}

export async function CardPageView({ clinicId, base, asAdmin, editing, testSent, slug }: View & { slug: string }) {
  const loaded = await loadClinicAccess(createAdminClient(), clinicId);
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry?.version) notFound();
  const sop = entry.builder.repeatable && entry.interview ? entry.interview : null;
  const plan = isChat(entry.builder);
  const safehouse = isSafehouse(entry.builder);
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
  if (sealedNote && !(asAdmin && editing))
    return (
      <>
        {asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />}
        <OptionBHeader back={{ href: base, label: "Your cards" }} title={entry.builder.card_title} sub="Operation cleared · file sealed" chip={<LabelChip color={entry.builder.label_color} name={entry.builder.label_name} />} />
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
        sub={safehouse ? "Review your setup guide, download the PDF, then follow it and submit your proof." : plan ? "Review and edit your plan, then download your PDF." : "Review and edit your card, then Check & finish and download your PDF."}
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
        noun={safehouse ? "setup guide" : "plan"}
        finished={qualityPassed(entry.interview) ? entry.interview.quality : null}
      />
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

// Mission 02 proof: what to submit for one safehouse step, its latest proof and the form.
export async function ProofPageView({ clinicId, base, asAdmin, stepKey }: View & { stepKey: string }) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  if (!loaded) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  const step = stage2Step(stepKey);
  const spec = PROOF[stepKey];
  if (!step || step.mode !== "debrief" || !spec) notFound();
  const [done, proofs] = await Promise.all([getClinicSteps(db, clinicId), latestProofs(db, clinicId)]);
  const open = stage2Open(stepKey, stage1DoneOf(loaded.clinic, loaded.access, done), done);
  const debrief = loaded.access.find((a) => a.builder.slug === stepKey);
  const proof = proofs.get(stepKey);
  const back = `${base}#mission-02`;
  const banner = asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />;
  const header = <OptionBHeader back={{ href: back, label: "Mission 02" }} title={`Proof: ${step.name}`} sub={step.real} />;
  if (done.has(stepKey))
    return (
      <>
        {banner}
        {header}
        <Notice tone="success" title="Verified">
          <p>VFDA verified this step{proof?.review_note ? `: ${proof.review_note}` : "."}</p>
        </Notice>
      </>
    );
  if (!open || !debrief?.interview?.card)
    return (
      <>
        {banner}
        {header}
        <Notice tone="info" title={!open ? "This step isn't open yet" : "Finish the debrief first"}>
          <p>{!open ? (debrief?.waitingOn ?? "It opens when the step before it is verified.") : "Do the debrief and build your setup PDF, then come back here to submit your proof."}</p>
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
      <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-6">
        <h2 className="text-lg font-semibold">How to submit your proof</h2>
        <p className="text-muted">{spec.intro}</p>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 leading-relaxed">
          {spec.how.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
        <p className="text-sm text-muted">
          VFDA checks it, usually within one business day. When it&apos;s verified, the next step opens. If something&apos;s missing, it comes back here with what to fix.
        </p>
      </section>
      {proof?.status === "submitted" && (
        <Notice tone="warning" title="Waiting for VFDA">
          <p>You submitted proof on {new Date(proof.submitted_at).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" })}. VFDA will verify it. You can resubmit below if something changed.</p>
        </Notice>
      )}
      {proof?.status === "rejected" && (
        <Notice tone="danger" title="Sent back: please fix and resubmit">
          {proof.review_note && <p>{proof.review_note}</p>}
          {!!proof.ai?.reasons.length && (
            <ul className="mt-1 list-disc pl-5">
              {proof.ai.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}
      <ProofForm stepKey={stepKey} clinicId={asAdmin ? clinicId : undefined} fields={spec.fields} shots={spec.shots} back={back} />
    </>
  );
}
