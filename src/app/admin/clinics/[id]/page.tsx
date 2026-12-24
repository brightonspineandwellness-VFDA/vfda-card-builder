import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton, ActionForm, DeleteClinic } from "@/components/admin/forms";
import { clinicVasAll } from "@/lib/quiz-app";
import { LabelChip } from "@/components/builder/label-chip";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { ButtonLink, Card, EmptyState, Field, linkClass, PageHeader, StatusBadge, Table, td, th } from "@/components/ui";
import { loadClinicAccess, runNoun, statusLabel, sopKey, sopTitle, type BuilderAccess } from "@/lib/access";
import { isCore, isPlanner } from "@/lib/builders";
import { jumpToAction, m3PartAction, opCompleteAction, type Checkpoint } from "@/lib/test-actions";
import { demoOpKey, DEMO_W1_KEY, isTestClinic } from "@/lib/test-mode";
import {
  addDoctor,
  removeDoctorAction,
  resendDoctorLink,
  resetInterview,
  sendInactivityTest,
  demoStep,
  hideVaAction,
  missionSwitchAction,
  setAllOverrides,
  setOverride,
  setUnlockMode,
  updateClinic,
} from "@/lib/admin-actions";
import { requireRole } from "@/lib/auth";
import { loadDoctors } from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/server";
import { coachVerifyAction, dossierAction, markStepAction, reopenStepAction } from "@/lib/proof-actions";
import { stepRecords } from "@/lib/proofs";
import { DEMO_M1, DEMO_QUIZ_KEY, getClinicSteps, OPEN_M2, HIRE, READINESS_KEY, SHADOW_KEYS, STAGE2, STAGE2_KEYS } from "@/lib/steps";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ClinicPage({ params }: PageProps<"/admin/clinics/[id]">) {
  return (
    <SignedInPage area="VFDA admin">
      <Suspense fallback={<Loading />}>
        <Clinic params={params} />
      </Suspense>
    </SignedInPage>
  );
}

const showDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "never";

async function Clinic({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("vfda_admin");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, id);
  if (!loaded) notFound();
  const { clinic, access } = loaded;
  const [doctors, done, records, vas] = await Promise.all([loadDoctors(db, id), getClinicSteps(db, id), stepRecords(db, id), clinicVasAll(db, id)]);
  const auto = clinic.unlock_mode === "auto";
  const s2Count = STAGE2_KEYS.filter((k) => done.has(k)).length;

  return (
    <>
      <PageHeader
        title={clinic.name}
        breadcrumbs={[{ label: "Clinics", href: "/admin" }, { label: clinic.name }]}
        description={clinic.trello_board_name ? `Trello: ${clinic.trello_board_name}` : "Trello board not linked yet"}
        actions={<ButtonLink href={`/admin/clinics/${id}/doctor-view`}>View as doctor</ButtonLink>}
      />

      {isTestClinic(clinic) && <TestControls id={id} clinicName={clinic.name} access={access} done={done} />}

      <Card title="Unlock mode">
        <div className="flex flex-wrap gap-3">
          <ActionButton action={setUnlockMode.bind(null, id, "auto")} variant={auto ? "primary" : "secondary"} size="md" pressed={auto}>
            Auto unlock: next builder opens when the previous card is pushed
          </ActionButton>
          <ActionButton action={setUnlockMode.bind(null, id, "manual")} variant={!auto ? "primary" : "secondary"} size="md" pressed={!auto}>
            Manual: you unlock each builder
          </ActionButton>
        </div>
        <p className="text-sm text-muted">
          Your lock or unlock on a builder always wins over the mode. A builder the doctor already started stays open unless you lock it; their
          answers are kept either way.
        </p>
      </Card>

      <Card
        title="Builders for this clinic"
        description="In unlock order. Change the order under Builders."
        actions={
          <>
            <ActionButton action={setAllOverrides.bind(null, id, "open")}>Unlock all</ActionButton>
            <ActionButton action={setAllOverrides.bind(null, id, "locked")}>Lock all not started</ActionButton>
            <ActionButton action={setAllOverrides.bind(null, id, null)}>Clear all overrides</ActionButton>
          </>
        }
      >
        {!access.length ? (
          <EmptyState title="No live builders">Turn builders on under Builders.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>#</th>
                <th className={th}>Builder</th>
                <th className={th}>Status</th>
                <th className={th}>Access</th>
                <th className={th}>Interview</th>
              </tr>
            </thead>
            <tbody>
              {access.map((a, n) => (
                <tr key={a.builder.id}>
                  <td className={td}>{n + 1}</td>
                  <td className={td}>
                    <span className="flex flex-wrap items-center gap-2">
                      <LabelChip color={a.builder.label_color} name={a.builder.label_name} />
                      {a.builder.name}
                    </span>
                  </td>
                  <td className={td}>
                    <StatusBadge
                      label={
                        a.builder.repeatable
                          ? a.status === "locked"
                            ? "Locked"
                            : isPlanner(a.builder)
                              ? "Open (monthly planner)"
                              : "Open (repeatable)"
                          : statusLabel(a)
                      }
                    />
                    {isPlanner(a.builder) && a.status === "locked" && (
                      <span className="mt-1 block text-xs text-muted">Bonus planner: click Unlocked to give this clinic access.</span>
                    )}
                    {a.status === "locked" && a.override !== "locked" && <span className="mt-1 block text-xs text-muted">{a.waitingOn}</span>}
                  </td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1.5">
                      <ActionButton
                        action={setOverride.bind(null, id, a.builder.id, "open")}
                        variant={a.override === "open" ? "primary" : "secondary"}
                        pressed={a.override === "open"}
                        label={`Unlock ${a.builder.name}`}
                      >
                        Unlocked
                      </ActionButton>
                      <ActionButton
                        action={setOverride.bind(null, id, a.builder.id, "locked")}
                        variant={a.override === "locked" ? "primary" : "secondary"}
                        pressed={a.override === "locked"}
                        label={`Lock ${a.builder.name}`}
                      >
                        Locked
                      </ActionButton>
                      <ActionButton
                        action={setOverride.bind(null, id, a.builder.id, null)}
                        variant={a.override === null ? "primary" : "secondary"}
                        pressed={a.override === null}
                        label={`Follow unlock mode for ${a.builder.name}`}
                      >
                        {auto ? "Auto" : "Mode"}
                      </ActionButton>
                    </span>
                  </td>
                  <td className={td}>
                    {a.builder.repeatable ? (
                      a.sops.length ? (
                        <ul className="flex flex-col gap-1.5">
                          {a.sops.map((i) => (
                            <li key={i.id} className="flex flex-wrap items-center gap-2">
                              <Link href={`/admin/clinics/${id}/b/${sopKey(a.builder.slug, i.seq)}`} className={linkClass}>
                                {sopTitle(i, runNoun(a.builder))}
                              </Link>
                              <span className="text-xs text-muted">{i.status === "pushed" ? "Done" : "In progress"}</span>
                              <ActionButton
                                action={resetInterview.bind(null, id, a.builder.id, i.seq)}
                                variant="ghost"
                                confirm={isPlanner(a.builder) ? "Delete this plan and its chat?" : "Delete this SOP and its interview? The Trello card stays."}
                              >
                                Delete
                              </ActionButton>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted">{isPlanner(a.builder) ? "No plans yet" : "No SOPs yet"}</span>
                      )
                    ) : a.interview ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/clinics/${id}/b/${a.builder.slug}`} className={linkClass}>
                          View
                        </Link>
                        {a.interview.trello_card_url && (
                          <a href={a.interview.trello_card_url} target="_blank" rel="noreferrer" className={linkClass}>
                            Trello ↗
                          </a>
                        )}
                        <ActionButton
                          action={resetInterview.bind(null, id, a.builder.id)}
                          variant="ghost"
                          confirm="Erase this interview? The Trello card stays."
                        >
                          Reset
                        </ActionButton>
                      </span>
                    ) : (
                      <span className="text-muted">Not started</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <span id="mission-02" />
      <Card
        title="Mission 02 · Build the safehouse"
        description={`${s2Count}/12 steps done. Dossier A opens after Mission 01; inside A and B the steps go in any order. B opens once A's debriefs are done (the live install can still be pending); C needs A and B done, live install included, and runs in order. Debrief steps finish with the doctor's self-check; you mark remote access done after the live install, and the final interview (readiness check) opens Mission 03.`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded border border-line p-3">
          <span className="text-sm">
            <span className="font-semibold">Open Mission 02 before Mission 01 is finished</span>
            <span className="block text-muted">For returning offices: Missions 02 and 03 open, and the 7 operations keep their real progress.</span>
          </span>
          <ActionButton action={missionSwitchAction.bind(null, id, OPEN_M2, !done.has(OPEN_M2))} pressed={done.has(OPEN_M2)}>
            {done.has(OPEN_M2) ? "Opened by VFDA: close again" : "Open Mission 02 now"}
          </ActionButton>
        </div>
        <div className="mb-2 flex flex-col gap-2 rounded border border-line p-3">
          <span className="text-sm font-semibold">Quick controls (demos and walkthrough videos)</span>
          <span className="text-sm text-muted">
            Complete: ticks this dossier and the ones before it. Lock: undoes this dossier and everything after it, so it&apos;s the current one again (chats and PDFs kept). Lock + clear chats: also deletes those debrief chats so each one starts fresh.
          </span>
          {STAGE2.map((g) => (
            <div key={g.code} className="flex flex-wrap items-center gap-2">
              <span className="w-44 text-sm font-semibold">
                Dossier {g.code} · {g.name}
              </span>
              <ActionButton action={dossierAction.bind(null, id, g.code, "complete")}>Complete</ActionButton>
              <ActionButton action={dossierAction.bind(null, id, g.code, "lock")}>Lock</ActionButton>
              <ActionButton action={dossierAction.bind(null, id, g.code, "fresh")} confirm={`Clear the debrief chats for Dossier ${g.code} and everything after it? The doctor's answers in those chats are deleted.`}>
                Lock + clear chats
              </ActionButton>
            </div>
          ))}
        </div>
        <div className="flex flex-col divide-y divide-line">
          {STAGE2.flatMap((g) => g.steps.map((s) => ({ g, s }))).map(({ g, s }) => {
            const r = records.get(s.key);
            const isDone = done.has(s.key);
            return (
              <section key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="font-semibold">
                    {g.code} · {s.name}
                  </span>{" "}
                  <span className="text-muted">({s.real})</span>
                  {r && <span className="block text-sm text-muted">{r.review_note ?? r.status} · {showDate(r.submitted_at)}</span>}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={isDone ? (s.mode === "read" ? "Read" : s.mode === "coach" ? "Installed" : "Self-checked") : s.mode === "coach" ? "Awaiting live install" : "Not done"}
                    tone={isDone ? "success" : undefined}
                  />
                  {s.mode === "coach" && (
                    <form className="flex items-center gap-2">
                      {isDone ? (
                        <button formAction={coachVerifyAction.bind(null, id, s.key, false)} className="rounded border border-line px-3 py-1.5 text-sm">
                          Reopen
                        </button>
                      ) : (
                        <button formAction={coachVerifyAction.bind(null, id, s.key, true)} className="rounded bg-primary px-3 py-1.5 text-sm text-primary-fg">
                          Live install done
                        </button>
                      )}
                    </form>
                  )}
                  {s.mode === "debrief" && isDone && (
                    <form className="flex items-center gap-2">
                      <input name="note" placeholder="Why (optional)" className="w-40" />
                      <button formAction={reopenStepAction.bind(null, id, s.key)} className="rounded border border-line px-3 py-1.5 text-sm">
                        Reopen
                      </button>
                    </form>
                  )}
                  {s.mode === "read" && isDone && (
                    <form className="flex items-center gap-2">
                      <button formAction={markStepAction.bind(null, id, s.key, false)} className="rounded border border-line px-3 py-1.5 text-sm">
                        Reopen
                      </button>
                    </form>
                  )}
                  {s.mode !== "coach" && !isDone && (
                    <form className="flex items-center gap-2">
                      <button formAction={markStepAction.bind(null, id, s.key, true)} className="rounded bg-primary px-3 py-1.5 text-sm text-primary-fg" title="Done without the doctor redoing it (chats and PDFs kept)">
                        Mark done
                      </button>
                    </form>
                  )}
                </span>
              </section>
            );
          })}
          <section className="flex flex-wrap items-center justify-between gap-2 py-4">
            <span>
              <span className="font-semibold">Final interview before hire (readiness check, 15 minutes with Dr. Matt)</span>
              <span className="block text-sm text-muted">
                {done.has(READINESS_KEY)
                  ? `Passed · ${records.get(READINESS_KEY) ? showDate(records.get(READINESS_KEY)!.submitted_at) : ""}`
                  : s2Count === STAGE2_KEYS.length
                    ? "All 12 steps done: book it, go through every step on their screen, then mark it passed. That opens Mission 03."
                    : "Opens to book when all 12 steps are done."}
              </span>
            </span>
            <form className="flex flex-wrap items-center gap-2">
              {done.has(READINESS_KEY) ? (
                <button formAction={coachVerifyAction.bind(null, id, READINESS_KEY, false)} className="rounded border border-line px-3 py-1.5 text-sm">
                  Reopen
                </button>
              ) : (
                <>
                  <input name="note" placeholder="Note (optional)" className="w-48" />
                  <button formAction={coachVerifyAction.bind(null, id, READINESS_KEY, true)} className="rounded bg-primary px-3 py-1.5 text-sm text-primary-fg">
                    Final interview passed: open Mission 03
                  </button>
                </>
              )}
            </form>
          </section>
        </div>
      </Card>

      {vas.length > 0 && (
        <Card
          title="VAs on this board"
          description="VAs from the quiz app linked to this office's doctors. Hide one (e.g. a VA who left) and their quiz and call reports leave the doctor's board and stop counting toward field training. Nothing is deleted in the quiz app; Show brings them back."
        >
          <div className="flex flex-col divide-y divide-line">
            {vas.map((v) => (
              <section key={v.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <span className="font-semibold">{v.name}</span> <span className="text-muted">· {v.quizzes} quiz{v.quizzes === 1 ? "" : "zes"}</span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge label={v.hidden ? "Hidden" : "On the board"} tone={v.hidden ? undefined : "success"} />
                  <ActionButton action={hideVaAction.bind(null, id, v.key, !v.hidden)}>{v.hidden ? "Show" : "Hide from this board"}</ActionButton>
                </span>
              </section>
            ))}
          </div>
        </Card>
      )}

      <Card
        title="Training demo"
        description="For VFDA training and show-and-tell offices only. Each button clears the next mission so you can show how the missions open: all 7 operations → Mission 02 → Mission 03 and field training → the Shadow. Reset puts the office back to its real progress (built cards are never touched)."
      >
        <div className="flex flex-wrap gap-3">
          {done.has(DEMO_M1) ? (
            <ActionButton action={missionSwitchAction.bind(null, id, DEMO_M1, false)}>Undo 1: Mission 01 back to real progress</ActionButton>
          ) : (
            <ActionButton action={demoStep.bind(null, id, "m1")}>1. Clear Mission 01</ActionButton>
          )}
          <ActionButton action={demoStep.bind(null, id, "m2")}>2. Clear Mission 02</ActionButton>
          <ActionButton action={demoStep.bind(null, id, "m3")}>3. Clear Mission 03 (hire + quizzes)</ActionButton>
          <ActionButton action={demoStep.bind(null, id, "reset")} confirm="Reset the demo? Mission 02, Mission 03 and Shadow ticks for this office are cleared.">
            Reset demo
          </ActionButton>
        </div>
      </Card>

      <Card
        title="Doctors"
        description="Each doctor has their own login for this clinic and sees the same cards. If no doctor signs in for 9 days during Missions 01-02, VFDA gets a Slack alert."
        actions={<ActionButton action={sendInactivityTest.bind(null, id)}>Send test inactivity alert</ActionButton>}
      >
        {doctors.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {doctors.map((d) => (
              <li key={d.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                <span>
                  <span className="font-semibold">{d.full_name || d.email}</span>
                  <span className="block text-sm text-muted">
                    {d.email} · last sign-in {showDate(d.lastSignIn)}
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  <ActionButton action={resendDoctorLink.bind(null, id, d.id)}>Send sign-in link</ActionButton>
                  <ActionButton action={removeDoctorAction.bind(null, id, d.id)} variant="danger" confirm="Delete this doctor's login?">
                    Remove
                  </ActionButton>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">No doctors yet.</p>
        )}
        <ActionForm action={addDoctor.bind(null, id)} submit="Add doctor & send login" resetOnSuccess className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Doctor's name" htmlFor="dname">
              <input id="dname" name="name" required maxLength={200} className="w-full" />
            </Field>
            <Field label="Email" htmlFor="demail">
              <input id="demail" name="email" type="email" required className="w-full" />
            </Field>
          </div>
        </ActionForm>
      </Card>

      <Card title="Clinic details">
        <ActionForm action={updateClinic.bind(null, id)} submit="Save details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Clinic name" htmlFor="cname">
              <input id="cname" name="name" defaultValue={clinic.name} required maxLength={200} className="w-full" />
            </Field>
            <Field label="Trello board link" htmlFor="board" helper="Clear it to unlink. VFDA's Trello account must be a member of the board.">
              <input id="board" name="board" defaultValue={clinic.trello_board_url ?? ""} placeholder="https://trello.com/b/…" className="w-full" />
            </Field>
          </div>
        </ActionForm>
      </Card>

      <Card title="Danger zone">
        <DeleteClinic clinicId={id} name={clinic.name} />
      </Card>
    </>
  );
}

// Test controls: test clinics only (src/lib/test-mode.ts). Start any section fresh, then complete or undo single parts.
const JUMPS: { to: Checkpoint; label: string }[] = [
  { to: "m1", label: "Mission 01 (reset everything)" },
  { to: "A", label: "Dossier A" },
  { to: "B", label: "Dossier B" },
  { to: "C", label: "Dossier C" },
  { to: "final", label: "Final interview" },
  { to: "hire", label: "Mission 03: hire" },
  { to: "w1", label: "Field training week 1" },
  { to: "w2", label: "Field training week 2" },
  { to: "shadow", label: "30-day Shadow" },
];

function TestControls({ id, clinicName, access, done }: { id: string; clinicName: string; access: BuilderAccess[]; done: Set<string> }) {
  const core = access.filter((a) => isCore(a.builder));
  const row = "flex flex-wrap items-center gap-2";
  const name = "w-56 text-sm font-semibold";
  const quizzes = done.has(DEMO_QUIZ_KEY) ? "Weeks 1 and 2 done" : done.has(DEMO_W1_KEY) ? "Week 1 done" : "None";
  return (
    <Card
      title="Test controls (test clinics only)"
      description="For testing every section as a doctor would. Start at: puts the office at the start of that section, with everything before it done and everything after it cleared (debrief chats from that dossier on start fresh). Then use View as doctor. Mission 01 (reset everything) deletes every chat and card in the app for this office; cards already on Trello stay there."
    >
      <div className="flex flex-col gap-2 rounded border border-line p-3">
        <span className="text-sm font-semibold">Start at</span>
        <div className="flex flex-wrap gap-2">
          {JUMPS.map((j) => (
            <ActionButton
              key={j.to}
              action={jumpToAction.bind(null, id, j.to)}
              confirm={j.to === "m1" ? `Reset ${clinicName} completely? Every chat, card, tick, self-check and Dead Drop file in the app for this office is deleted. Its Trello cards stay.` : undefined}
            >
              {j.label}
            </ActionButton>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded border border-line p-3">
        <span className="text-sm font-semibold">Mission 01 · one operation at a time</span>
        <span className="text-sm text-muted">Complete marks it done without building it and opens the next one. Lock and unlock are in Builders for this clinic below.</span>
        {core.map((a, i) => {
          const on = done.has(demoOpKey(a.builder.slug));
          const next = core[i + 1]?.builder.id ?? null;
          return (
            <div key={a.builder.id} className={row}>
              <span className={name}>
                {i + 1}. {a.builder.name}
              </span>
              {on ? (
                <ActionButton action={opCompleteAction.bind(null, id, a.builder.slug, next, false)}>Undo complete</ActionButton>
              ) : (
                <ActionButton action={opCompleteAction.bind(null, id, a.builder.slug, next, true)}>Complete</ActionButton>
              )}
              <ActionButton action={resetInterview.bind(null, id, a.builder.id)} confirm={`Clear the ${a.builder.name} chat and card for ${clinicName}?`}>
                Reset chat
              </ActionButton>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 rounded border border-line p-3">
        <span className="text-sm font-semibold">Mission 02 · one dossier at a time</span>
        <span className="text-sm text-muted">Single steps: Reopen in the Mission 02 card below. Final interview: its pass button below.</span>
        {STAGE2.map((g) => (
          <div key={g.code} className={row}>
            <span className={name}>
              Dossier {g.code} · {g.name}
            </span>
            <ActionButton action={dossierAction.bind(null, id, g.code, "complete")}>Complete</ActionButton>
            <ActionButton action={dossierAction.bind(null, id, g.code, "lock")}>Lock</ActionButton>
            <ActionButton action={dossierAction.bind(null, id, g.code, "fresh")} confirm={`Clear the debrief chats for Dossier ${g.code} and everything after it?`}>
              Lock + clear chats
            </ActionButton>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded border border-line p-3">
        <span className="text-sm font-semibold">Mission 03 and Shadow · Demo VA results</span>
        <span className="text-sm text-muted">
          The quiz weeks fill in a sample VA (&quot;Demo VA&quot;) with scores, one retake, sample quiz report PDFs and, with week 2, three call practice
          reports. Sample data only: nothing is sent to the quiz app. Quizzes now: {quizzes}.
        </span>
        <div className={row}>
          <span className={name}>Hire</span>
          <ActionButton action={m3PartAction.bind(null, id, "hire", !done.has(HIRE.key))}>{done.has(HIRE.key) ? "Undo hire" : "Mark hired"}</ActionButton>
        </div>
        <div className={row}>
          <span className={name}>Field training week 1</span>
          <ActionButton action={m3PartAction.bind(null, id, "w1", true)}>Complete</ActionButton>
          <ActionButton action={m3PartAction.bind(null, id, "w1", false)}>Clear quizzes</ActionButton>
        </div>
        <div className={row}>
          <span className={name}>Field training week 2</span>
          <ActionButton action={m3PartAction.bind(null, id, "w2", true)}>Complete</ActionButton>
          <ActionButton action={m3PartAction.bind(null, id, "w2", false)}>Undo (keep week 1)</ActionButton>
        </div>
        <div className={row}>
          <span className={name}>30-day Shadow</span>
          <ActionButton action={m3PartAction.bind(null, id, "shadow", true)}>Pass all drills</ActionButton>
          <ActionButton action={m3PartAction.bind(null, id, "shadow", false)}>Reset drills</ActionButton>
          <span className="text-sm text-muted">{SHADOW_KEYS.filter((k) => done.has(k)).length}/{SHADOW_KEYS.length} passed</span>
        </div>
      </div>
    </Card>
  );
}
