import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton, ActionForm, DeleteClinic } from "@/components/admin/forms";
import { LabelChip } from "@/components/builder/label-chip";
import { Loading, SignedInPage } from "@/components/signed-in-page";
import { ButtonLink, Card, EmptyState, Field, linkClass, PageHeader, StatusBadge, Table, td, th } from "@/components/ui";
import { loadClinicAccess, runNoun, statusLabel, sopKey, sopTitle } from "@/lib/access";
import { isPlanner } from "@/lib/builders";
import {
  addDoctor,
  removeDoctorAction,
  resendDoctorLink,
  resetInterview,
  sendInactivityTest,
  demoStep,
  setAllOverrides,
  setOverride,
  setUnlockMode,
  updateClinic,
} from "@/lib/admin-actions";
import { requireRole } from "@/lib/auth";
import { loadDoctors } from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/server";
import { coachVerifyAction, reviewProofAction } from "@/lib/proof-actions";
import { latestProofs, PROOF, signedProofUrls } from "@/lib/proofs";
import { getClinicSteps, STAGE2 } from "@/lib/steps";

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
  const [doctors, done, proofs] = await Promise.all([loadDoctors(db, id), getClinicSteps(db, id), latestProofs(db, id)]);
  const auto = clinic.unlock_mode === "auto";
  const shots = new Map(await Promise.all([...proofs.values()].map(async (p) => [p.id, await signedProofUrls(db, p.files)] as const)));

  return (
    <>
      <PageHeader
        title={clinic.name}
        breadcrumbs={[{ label: "Clinics", href: "/admin" }, { label: clinic.name }]}
        description={clinic.trello_board_name ? `Trello: ${clinic.trello_board_name}` : "Trello board not linked yet"}
        actions={<ButtonLink href={`/admin/clinics/${id}/doctor-view`}>View as doctor</ButtonLink>}
      />

      <span id="proofs" />
      <Card title="Mission 02 proofs" description="Each safehouse step opens when the one before it is verified. Check the proof (and anything VFDA checks itself), then verify or send it back with what to fix.">
        <div className="flex flex-col divide-y divide-line">
          {STAGE2.flatMap((g) => g.steps.map((s) => ({ g, s }))).map(({ g, s }) => {
            const p = proofs.get(s.key);
            const spec = PROOF[s.key];
            const isDone = done.has(s.key);
            return (
              <section key={s.key} className="flex flex-col gap-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {g.code} · {s.name} <span className="font-normal text-muted">({s.real})</span>
                  </span>
                  <StatusBadge
                    label={isDone ? "Verified" : s.mode === "read" ? "Doctor ticks it" : s.mode === "coach" ? "Awaiting live install" : p?.status === "submitted" ? "Proof to review" : p?.status === "rejected" ? "Sent back" : "No proof yet"}
                    tone={isDone ? "success" : p?.status === "submitted" ? "warning" : undefined}
                  />
                </div>
                {s.mode === "coach" && (
                  <form className="flex flex-wrap items-end gap-2">
                    <input name="note" placeholder="Note (optional), e.g. who did the install" className="min-w-[240px] flex-1" />
                    {isDone ? (
                      <button formAction={coachVerifyAction.bind(null, id, s.key, false)} className="rounded border border-line px-3 py-1.5 text-sm">
                        Reopen
                      </button>
                    ) : (
                      <button formAction={coachVerifyAction.bind(null, id, s.key, true)} className="rounded bg-primary px-3 py-1.5 text-sm text-primary-fg">
                        Live install done: verify
                      </button>
                    )}
                  </form>
                )}
                {spec?.vfdaChecks && !isDone && <p className="text-sm text-muted">VFDA checks: {spec.vfdaChecks}</p>}
                {p && s.mode === "debrief" && (
                  <div className="flex flex-col gap-2 rounded border border-line p-3 text-sm">
                    <span className="text-muted">Submitted {showDate(p.submitted_at)}{p.reviewed_at ? ` · reviewed ${showDate(p.reviewed_at)}` : ""}</span>
                    {spec?.fields.map((f) => (
                      <p key={f.key}>
                        <span className="font-semibold">{f.label}:</span> {p.fields[f.key] || "(blank)"}
                      </p>
                    ))}
                    {p.ai && (
                      <p>
                        <span className="font-semibold">Automatic check: {p.ai.verdict}.</span> {p.ai.summary}
                        {p.ai.reasons.length > 0 && ` ${p.ai.reasons.join(" ")}`}
                        {p.ai.phi_or_secret && " (Patient info or a password was visible: the screenshots were deleted.)"}
                      </p>
                    )}
                    {p.review_note && <p><span className="font-semibold">Note:</span> {p.review_note}</p>}
                    {(shots.get(p.id) ?? []).filter(Boolean).length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {(shots.get(p.id) ?? []).filter(Boolean).map((u, i) => (
                          <a key={i} href={u} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt={`Proof screenshot ${i + 1}`} className="h-28 w-auto rounded border border-line" />
                          </a>
                        ))}
                      </div>
                    )}
                    {p.status === "submitted" && (
                      <form className="flex flex-wrap items-end gap-2">
                        <input name="note" placeholder="What to fix (needed to send back)" className="min-w-[240px] flex-1" />
                        <button formAction={reviewProofAction.bind(null, p.id, "reject")} className="rounded border border-line px-3 py-1.5 text-sm">
                          Send back
                        </button>
                        <button formAction={reviewProofAction.bind(null, p.id, "verify")} className="rounded bg-primary px-3 py-1.5 text-sm text-primary-fg">
                          Verify
                        </button>
                      </form>
                    )}
                    {p.status === "verified" && isDone && (
                      <form className="flex flex-wrap items-end gap-2">
                        <input name="note" placeholder="Why it's reopened" className="min-w-[240px] flex-1" />
                        <button formAction={reviewProofAction.bind(null, p.id, "reject")} className="rounded border border-line px-3 py-1.5 text-sm">
                          Reopen
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </Card>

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

      <Card
        title="Training demo"
        description="For VFDA training and show-and-tell offices only. Each button clears the next mission so you can show how the missions open: all 7 operations → Mission 02 → Mission 03 and field training → the Shadow. Reset puts the office back to its real progress (built cards are never touched)."
      >
        <div className="flex flex-wrap gap-3">
          <ActionButton action={demoStep.bind(null, id, "m1")}>1. Clear Mission 01</ActionButton>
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
