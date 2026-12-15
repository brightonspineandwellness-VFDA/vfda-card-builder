import { notFound } from "next/navigation";
import { CardEditor } from "@/components/builder/card-editor";
import { Chat } from "@/components/builder/chat";
import { PlannerChat } from "@/components/builder/planner-chat";
import { LabelChip } from "@/components/builder/label-chip";
import { Button, ButtonLink, EmptyState, linkClass, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { loadClinicAccess, parseKey, resolveEntry, runNoun, sopKey, sopTitle, statusLabel, type BuilderAccess } from "@/lib/access";
import { isPlanner } from "@/lib/builders";
import { startSopAction } from "@/lib/interview-actions";
import { ensureInterview } from "@/lib/interviews";
import { trelloPushEnabled } from "@/lib/trello";
import { cardHash, QUALITY_RULES, qualityPassed } from "@/lib/quality";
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

// Option B "training track": headline and count, the 7 core cards as stops on
// a track, then every card (SOP Architect first, same size as the rest).
export async function DoctorHomeView({ clinicId, base, asAdmin, doctorName }: View & { doctorName?: string }) {
  const loaded = await loadClinicAccess(createAdminClient(), clinicId);
  if (!loaded) return <Notice tone="warning" title="No clinic yet">Your login isn&apos;t linked to a clinic. Ask your VFDA coach.</Notice>;
  const { clinic, access: all } = loaded;
  const access = all.filter((a) => !isPlanner(a.builder));
  const planners = all.filter((a) => isPlanner(a.builder));
  const core = access.filter((a) => !a.builder.repeatable);
  const done = core.filter((a) => a.status === "pushed").length;
  return (
    <>
      {asAdmin && <AdminBanner clinicId={clinicId} clinicName={clinic.name} />}
      <section className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-3">
          <span className="text-sm font-semibold text-hot">{doctorName ? `${doctorName} · ${clinic.name}` : clinic.name}</span>
          <h1 className="text-[2.5rem] leading-[1.04] font-bold tracking-[-0.03em] sm:text-[3.25rem]">
            Build your VA&apos;s playbook,
            <br />
            card by card.
          </h1>
          <p className="max-w-xl text-[1.0625rem] leading-relaxed text-muted">
            {core.length} core cards, in order. Each one is a short interview: answer in your own words or upload your SOP.
          </p>
        </div>
        {core.length > 0 && (
          <div className="flex flex-[1_1_200px] flex-col items-start gap-1">
            <span className="font-[family-name:var(--font-display)] text-[5rem] leading-none font-bold tracking-[-0.04em]">
              {done}
              <span className="text-[#B9BCCB]">/{core.length}</span>
            </span>
            <span className="text-sm font-semibold text-muted">cards finished</span>
          </div>
        )}
      </section>

      {core.length > 1 && <Track core={core} />}

      {trelloPushEnabled() && !clinic.trello_board_id && (
        <Notice tone="info" title="Your Trello board isn't linked yet">
          You can start building now. VFDA links your board before you push your first card.
        </Notice>
      )}
      {access.length === 0 ? (
        <EmptyState title="No cards yet">VFDA is setting up your builders.</EmptyState>
      ) : (
        <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
          {access.map((a) =>
            a.builder.repeatable ? (
              <RepeatableCard key={a.builder.id} a={a} base={base} clinicId={asAdmin ? clinicId : undefined} />
            ) : (
              <CoreCard key={a.builder.id} a={a} n={core.indexOf(a) + 1} base={base} />
            ),
          )}
        </ul>
      )}

      {planners.length > 0 && (
        <section aria-labelledby="planners-heading" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-hot">Bonus · Advanced</span>
            <h2 id="planners-heading" className="text-[1.75rem] leading-tight font-bold">
              Social Media and Marketing
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-muted">Monthly planners: a new plan every month, finished as a PDF your VA works from.</p>
          </div>
          <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
            {planners.map((a) => (
              <PlannerCard key={a.builder.id} a={a} base={base} clinicId={asAdmin ? clinicId : undefined} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// A bonus monthly planner on the cards page: "Start a new plan" and the clinic's saved plans.
function PlannerCard({ a, base, clinicId }: { a: BuilderAccess; base: string; clinicId?: string }) {
  const locked = a.status === "locked";
  const latest = [...a.sops].sort((x, y) => y.seq - x.seq)[0];
  return (
    <li className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <LabelChip color={a.builder.label_color} name={a.builder.label_name} />
        <span className={`text-xs font-semibold ${locked ? "text-muted" : "text-accent"}`}>
          {locked ? "Locked" : a.sops.length ? `${a.sops.length} plan${a.sops.length === 1 ? "" : "s"}` : "Unlocked"}
        </span>
      </div>
      <h3 className={`text-xl leading-snug ${locked ? "text-muted" : ""}`}>{a.builder.name}</h3>
      <p className="text-sm leading-relaxed text-muted">{a.version?.blurb}</p>
      <div className="mt-auto flex flex-col gap-2 pt-1">
        {locked ? (
          <p className="rounded-[var(--radius-control)] bg-surface-muted px-3 py-3 text-center text-sm text-muted">{a.waitingOn}</p>
        ) : (
          <>
            {latest && latest.status !== "pushed" ? (
              <ButtonLink href={`${base}/b/${sopKey(a.builder.slug, latest.seq)}`} variant="hot" className="w-full">
                Continue {sopTitle(latest, "Plan")}
              </ButtonLink>
            ) : (
              <form action={startSopAction.bind(null, a.builder.slug, clinicId, base)}>
                <Button type="submit" variant="primary" className="w-full">
                  Start a new plan
                </Button>
              </form>
            )}
            {a.sops.length > 0 && (
              <a href={`${base}/b/${a.builder.slug}`} className="text-center text-sm font-semibold text-foreground underline-offset-2 hover:underline">
                View my saved plans
              </a>
            )}
          </>
        )}
      </div>
    </li>
  );
}

const STOP: Record<BuilderAccess["status"], { label: string; text: string; dot: string }> = {
  pushed: { label: "Done", text: "text-accent", dot: "border-primary bg-primary text-white" },
  in_progress: { label: "In progress", text: "text-hot", dot: "border-hot bg-surface text-hot" },
  open: { label: "Ready", text: "text-foreground", dot: "border-primary bg-surface text-foreground" },
  locked: { label: "Locked", text: "text-muted", dot: "border-line bg-surface-muted text-muted" },
};

// The 7 core cards as stops on a line; the line fills up to the last finished card.
function Track({ core }: { core: BuilderAccess[] }) {
  const lastDone = core.reduce((n, a, i) => (a.status === "pushed" ? i : n), -1);
  const step = 100 / core.length;
  const fill = lastDone > 0 ? lastDone * step : 0;
  return (
    <section aria-label="Your training track" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-6 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Your training track</h2>
        <span className="text-sm text-muted">The next stop unlocks when you finish the one before</span>
      </div>
      <div className="overflow-x-auto">
        <ol className="relative grid min-w-[640px]" style={{ gridTemplateColumns: `repeat(${core.length}, minmax(0, 1fr))` }}>
          <span aria-hidden="true" className="absolute top-[21px] h-1 rounded bg-line" style={{ left: `${step / 2}%`, right: `${step / 2}%` }} />
          <span aria-hidden="true" className="absolute top-[21px] h-1 rounded bg-primary" style={{ left: `${step / 2}%`, width: `${fill}%` }} />
          {core.map((a, i) => {
            const st = STOP[a.status];
            return (
              <li key={a.builder.id} className="relative flex flex-col items-center gap-2 px-1.5 text-center">
                <span className={`flex h-[46px] w-[46px] items-center justify-center rounded-full border-[3px] font-[family-name:var(--font-display)] font-bold ${st.dot}`}>
                  {a.status === "pushed" ? "✓" : i + 1}
                </span>
                <span className="text-[0.8125rem] leading-snug font-semibold">{shortName(a.builder.name)}</span>
                <span className={`text-xs font-semibold ${st.text}`}>{st.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

// "Core Info: Basics of Chiropractic" -> "Basics of Chiropractic"
const shortName = (name: string) => name.replace(/^(core info|how to)\s*:\s*/i, "");

const CTA: Record<BuilderAccess["status"], { label: string; variant: "secondary" | "hot" | "primary" }> = {
  pushed: { label: "Review or update", variant: "secondary" },
  in_progress: { label: "Continue", variant: "hot" },
  open: { label: "Start interview", variant: "primary" },
  locked: { label: "", variant: "secondary" },
};

function CoreCard({ a, n, base }: { a: BuilderAccess; n: number; base: string }) {
  const locked = a.status === "locked";
  const st = STOP[a.status];
  return (
    <li
      className={`flex flex-col gap-2.5 rounded-[var(--radius-card)] border bg-surface p-5 ${a.status === "in_progress" ? "border-hot" : "border-line"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <LabelChip color={a.builder.label_color} name={a.builder.label_name} />
        <span className={`text-xs font-semibold ${st.text}`}>{statusLabel(a) === "Done" || a.status !== "pushed" ? st.label : statusLabel(a)}</span>
      </div>
      <h2 className={`text-xl leading-snug ${locked ? "text-muted" : ""}`}>
        {n}. {shortName(a.builder.name)}
      </h2>
      <p className="text-sm leading-relaxed text-muted">{a.version?.blurb}</p>
      <div className="mt-auto pt-1">
        {locked ? (
          <p className="rounded-[var(--radius-control)] bg-surface-muted px-3 py-3 text-center text-sm text-muted">{a.waitingOn}</p>
        ) : (
          <ButtonLink href={`${base}/b/${a.builder.slug}`} variant={CTA[a.status].variant} className="w-full">
            {CTA[a.status].label}
          </ButtonLink>
        )}
      </div>
    </li>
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

// The Office-Specific SOP Architect on the cards page: same card as the others,
// with "Create a new SOP" and a link to the clinic's saved SOPs.
function RepeatableCard({ a, base, clinicId }: { a: BuilderAccess; base: string; clinicId?: string }) {
  return (
    <li className="flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-primary bg-primary p-5 text-white">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center rounded-full bg-[#2E3768] px-2.5 py-1 text-[0.6875rem] font-bold tracking-wider text-[#D9D4FF] uppercase">
          {a.builder.label_name || "Custom SOP"}
        </span>
        <span className="text-xs font-semibold text-[#D9D4FF]">{a.status === "locked" ? "Locked" : "Always available"}</span>
      </div>
      <h2 className="text-xl leading-snug text-white">{a.builder.name}</h2>
      <p className="text-sm leading-relaxed text-[#C3C7DA]">{a.version?.blurb}</p>
      <div className="mt-auto flex flex-col gap-2 pt-1">
        {a.status === "locked" ? (
          <p className="rounded-[var(--radius-control)] bg-[#1F2752] px-3 py-3 text-center text-sm text-[#C3C7DA]">{a.waitingOn}</p>
        ) : (
          <>
            <form action={startSopAction.bind(null, a.builder.slug, clinicId, base)}>
              <Button type="submit" variant="hot" className="w-full">
                Create a new SOP
              </Button>
            </form>
            <a href={`${base}/b/${a.builder.slug}`} className="text-center text-sm font-semibold text-white underline-offset-2 hover:underline">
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

export async function BuilderView({ clinicId, base, asAdmin, slug, userId, doctorName }: View & { slug: string; userId: string; doctorName: string }) {
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, clinicId);
  const k = parseKey(decodeURIComponent(slug));
  const listOf = loaded?.access.find((a) => a.builder.repeatable && a.builder.slug === k?.slug && k?.seq === null);
  if (loaded && listOf) {
    if (listOf.status === "locked" && !asAdmin)
      return (
        <Notice tone="info" title={`${listOf.builder.name} is locked`}>
          <p>{listOf.waitingOn}.</p>
        </Notice>
      );
    return (
      <SavedSops entry={listOf} base={base} clinicId={asAdmin ? clinicId : undefined} banner={asAdmin && <AdminBanner clinicId={clinicId} clinicName={loaded.clinic.name} />} />
    );
  }
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry?.version) notFound();
  const sop = entry.builder.repeatable && entry.interview ? entry.interview : null;
  const plan = isPlanner(entry.builder);
  const noun = runNoun(entry.builder);
  const title = sop ? `${entry.builder.name}: ${sopTitle(sop, noun)}` : entry.builder.name;
  const crumbs = sop
    ? [{ label: "Your cards", href: base }, { label: plan ? "Saved plans" : "Saved SOPs", href: `${base}/b/${entry.builder.slug}` }, { label: sopTitle(sop, noun) }]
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
  if (plan)
    return (
      <>
        {banner}
        <OptionBHeader
          back={{ href: `${base}/b/${entry.builder.slug}`, label: "Saved plans" }}
          title={sop ? sopTitle(sop, noun) : entry.builder.name}
          sub={`${entry.builder.name} · one month per plan · your chat saves as you go`}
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
  const plan = isPlanner(entry.builder);
  const noun = runNoun(entry.builder);
  const name = sop ? `${entry.builder.name}: ${sopTitle(sop, noun)}` : entry.builder.name;
  const crumbs = [{ label: "Your cards", href: base }, { label: name, href: `${base}/b/${slug}` }, { label: plan ? "Plan" : "Card" }];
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
      <OptionBHeader
        back={{ href: `${base}/b/${slug}`, label: plan ? "Back to the chat" : "Back to the interview" }}
        title={sop ? sopTitle(sop, noun) : entry.builder.card_title}
        sub={plan ? "Review and edit your plan, then download your PDF." : "Review and edit your card, then Check & finish and download your PDF."}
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
        pushEnabled={trelloPushEnabled()}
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
        finished={qualityPassed(entry.interview) ? entry.interview.quality : null}
      />
    </>
  );
}
