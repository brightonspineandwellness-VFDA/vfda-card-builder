"use server";

// Mission 02: the doctor's self-check per step, VFDA's sign-off after the live remote-access install, and the
// readiness check (the gate to Mission 03). All of them write the step's row in clinic_steps (what every gate reads)
// and a line in step_proofs (when, and by whom).

import { revalidatePath } from "next/cache";
import { loadClinicAccess, stage1DoneOf } from "@/lib/access";
import { getCurrentUser } from "@/lib/auth";
import { appUrl, postToSlack } from "@/lib/notify";
import { SELF_CHECKS } from "@/lib/proofs";
import { getClinicSteps, READINESS_KEY, STAGE2, stage2Open, stage2Step, STAGE2_KEYS } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";
import { copyDossierCCards } from "@/lib/trello";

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
  // Dossier B done: Dossier C opens, and its 3 VFDA cards go onto the office's board.
  const throughB = STAGE2.slice(0, 2).flatMap((d) => d.steps.map((s) => s.key));
  if (throughB.includes(stepKey) && throughB.every((k) => k === stepKey || done.has(k))) await copyDossierCCards(db, cid);
  // Mission 02's last step done: VFDA books the readiness check.
  if (STAGE2_KEYS.every((k) => k === stepKey || done.has(k)))
    void postToSlack(`*${loaded.clinic.name}* finished Mission 02. Book their 15-minute final interview: ${appUrl()}/admin/clinics/${cid}#mission-02`);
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

// VFDA: mark one Mission 02 step done (or undo it) from the clinic page, without the doctor redoing it. For offices
// going through Mission 02 a second time. Debrief chats and PDFs are kept. A-3 has its own "Live install done".
export async function markStepAction(clinicId: string, stepKey: string, on: boolean, form: FormData) {
  const user = await getCurrentUser();
  const step = stage2Step(stepKey);
  if (user?.role !== "vfda_admin" || !UUID.test(clinicId) || !step || step.mode === "coach") return;
  const db = createAdminClient();
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || (on ? "Marked done by VFDA" : "Reopened by VFDA");
  await db.from("step_proofs").insert({ clinic_id: clinicId, step_key: stepKey, status: on ? "verified" : "rejected", fields: {}, files: [], ai: null, review_note: note, submitted_by: user.id, reviewed_by: user.id, reviewed_at: now() });
  if (on) {
    await db.from("clinic_steps").upsert({ clinic_id: clinicId, step_key: stepKey, done_by: user.id, done_at: now() });
    // This finished Dossier B: Dossier C's 3 VFDA cards go onto the office's board, as usual.
    const done = await getClinicSteps(db, clinicId);
    const throughB = STAGE2.slice(0, 2).flatMap((d) => d.steps.map((x) => x.key));
    if (throughB.includes(stepKey) && throughB.every((k) => done.has(k))) await copyDossierCCards(db, clinicId).catch((e) => console.error("copy C cards:", e));
  } else {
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

// VFDA: set a whole dossier's state on the clinic page (for demos and walkthrough videos).
//   "complete": every step of this dossier and the ones before it is done.
//   "lock":     this dossier and everything after it (plus the readiness check) is undone, so this dossier is the
//               current one again; debrief chats and setup PDFs are kept.
//   "fresh":    like "lock", and the debrief chats of those steps are deleted too, so each debrief starts over.
export async function dossierAction(clinicId: string, code: string, mode: "complete" | "lock" | "fresh"): Promise<{ ok: true; data: null } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (user?.role !== "vfda_admin" || !UUID.test(clinicId)) return { ok: false, error: "Not allowed." };
  const gi = STAGE2.findIndex((d) => d.code === code);
  if (gi < 0) return { ok: false, error: "Unknown dossier." };
  const db = createAdminClient();
  if (mode === "complete") {
    const keys = STAGE2.slice(0, gi + 1).flatMap((d) => d.steps.map((s) => s.key));
    if (gi >= 1) await copyDossierCCards(db, clinicId);
    const { error } = await db
      .from("clinic_steps")
      .upsert(keys.map((k) => ({ clinic_id: clinicId, step_key: k, done_by: user.id })), { onConflict: "clinic_id,step_key", ignoreDuplicates: true });
    if (error) return { ok: false, error: error.message };
  } else {
    const keys = STAGE2.slice(gi).flatMap((d) => d.steps.map((s) => s.key));
    const { error } = await db.from("clinic_steps").delete().eq("clinic_id", clinicId).in("step_key", [...keys, READINESS_KEY]);
    if (error) return { ok: false, error: error.message };
    if (mode === "fresh") {
      const { data: builders } = await db.from("builders").select("id").eq("kind", "safehouse").in("slug", keys);
      const ids = (builders ?? []).map((b: { id: string }) => b.id);
      if (ids.length) {
        const { error: e2 } = await db.from("interviews").delete().eq("clinic_id", clinicId).in("builder_id", ids);
        if (e2) return { ok: false, error: e2.message };
      }
    }
  }
  refresh(clinicId);
  return { ok: true, data: null };
}
