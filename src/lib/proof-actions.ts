"use server";

// Mission 02: the doctor's self-check per step, VFDA's sign-off after the live remote-access install, and the
// readiness check (the gate to Mission 03). All of them write the step's row in clinic_steps (what every gate reads)
// and a line in step_proofs (when, and by whom).

import { revalidatePath } from "next/cache";
import { loadClinicAccess, stage1DoneOf } from "@/lib/access";
import { getCurrentUser } from "@/lib/auth";
import { appUrl, postToSlack } from "@/lib/notify";
import { SELF_CHECKS } from "@/lib/proofs";
import { getClinicSteps, READINESS_KEY, stage2Open, stage2Step, STAGE2_KEYS } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string) => ({ ok: false, error }) as const;
const now = () => new Date().toISOString();

function refresh(cid: string) {
  revalidatePath("/doctor");
  revalidatePath(`/admin/clinics/${cid}`);
  revalidatePath(`/admin/clinics/${cid}/doctor-view`);
}

// The doctor ticks every item of a step's self-check: the step is done and the next one opens.
export async function selfCheckAction(stepKey: string, clinicId: string | undefined, ticked: number[]): Promise<Result> {
  const user = await getCurrentUser();
  if (!user?.role) return fail("Please sign in again.");
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) return fail("Clinic not found.");
  const step = stage2Step(stepKey);
  const check = SELF_CHECKS[stepKey];
  if (!step || step.mode !== "debrief" || !check) return fail("This step doesn't have a self-check.");
  const all = check.items.map((_, i) => i);
  if (!all.every((i) => ticked.includes(i))) return fail("Tick every item first. If something isn't done yet, finish it and come back.");

  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) return fail("Clinic not found.");
  const done = await getClinicSteps(db, cid);
  if (done.has(stepKey)) return { ok: true };
  if (!stage2Open(stepKey, stage1DoneOf(loaded.clinic, loaded.access, done), done)) return fail("This step isn't open yet.");
  const debrief = loaded.access.find((a) => a.builder.slug === stepKey);
  if (debrief && !debrief.interview?.card) return fail("Finish the debrief and build your setup PDF first.");

  await db.from("step_proofs").insert({
    clinic_id: cid,
    step_key: stepKey,
    status: "verified",
    fields: Object.fromEntries(check.items.map((t, i) => [String(i + 1), t])),
    files: [],
    ai: null,
    review_note: "Self-check",
    submitted_by: user.id,
  });
  const { error } = await db.from("clinic_steps").upsert({ clinic_id: cid, step_key: stepKey, done_by: user.id, done_at: now() });
  if (error) {
    console.error("self-check:", error.message);
    return fail("Saving didn't work. Try again in a minute.");
  }
  // Mission 02's last step done: VFDA books the readiness check.
  if (STAGE2_KEYS.every((k) => k === stepKey || done.has(k)))
    void postToSlack(`*${loaded.clinic.name}* finished Mission 02. Book their 15-minute readiness check: ${appUrl()}/admin/clinics/${cid}#mission-02`);
  refresh(cid);
  return { ok: true };
}

// VFDA: a "coach" step (A-3, the live ScreenConnect install) or the readiness check is done, or reopened.
export async function coachVerifyAction(clinicId: string, stepKey: string, verified: boolean, form: FormData) {
  const user = await getCurrentUser();
  const isCoachStep = stage2Step(stepKey)?.mode === "coach" || stepKey === READINESS_KEY;
  if (user?.role !== "vfda_admin" || !UUID.test(clinicId) || !isCoachStep) return;
  const db = createAdminClient();
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  if (verified) {
    await db.from("step_proofs").insert({ clinic_id: clinicId, step_key: stepKey, status: "verified", fields: {}, files: [], ai: null, review_note: note ?? "Done with VFDA", submitted_by: user.id, reviewed_by: user.id, reviewed_at: now() });
    await db.from("clinic_steps").upsert({ clinic_id: clinicId, step_key: stepKey, done_by: user.id, done_at: now() });
  } else {
    await db.from("step_proofs").insert({ clinic_id: clinicId, step_key: stepKey, status: "rejected", fields: {}, files: [], ai: null, review_note: note ?? "Reopened by VFDA", submitted_by: user.id, reviewed_by: user.id, reviewed_at: now() });
    await db.from("clinic_steps").delete().eq("clinic_id", clinicId).eq("step_key", stepKey);
  }
  refresh(clinicId);
}

// VFDA: reopen a self-checked step (the doctor ticks it again once it's fixed).
export async function reopenStepAction(clinicId: string, stepKey: string, form: FormData) {
  const user = await getCurrentUser();
  if (user?.role !== "vfda_admin" || !UUID.test(clinicId) || stage2Step(stepKey)?.mode !== "debrief") return;
  const db = createAdminClient();
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || "Reopened by VFDA";
  await db.from("step_proofs").insert({ clinic_id: clinicId, step_key: stepKey, status: "rejected", fields: {}, files: [], ai: null, review_note: note, submitted_by: user.id, reviewed_by: user.id, reviewed_at: now() });
  await db.from("clinic_steps").delete().eq("clinic_id", clinicId).eq("step_key", stepKey);
  refresh(clinicId);
}
