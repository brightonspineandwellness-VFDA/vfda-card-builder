"use server";

// Mission 02 proof: the doctor submits it (src/lib/proofs.ts), VFDA verifies or rejects it on the clinic page.
// Verifying writes the step's row in clinic_steps, which opens the next step.

import { revalidatePath } from "next/cache";
import { loadClinicAccess, stage1DoneOf } from "@/lib/access";
import { aiErrorMessage, checkProof, type ProofCheck } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { appUrl, postToSlack } from "@/lib/notify";
import { getProof, PROOF, PROOF_BUCKET, PROOF_MAX_BYTES, PROOF_TYPES, type ProofFile } from "@/lib/proofs";
import { getClinicSteps, stage2Open, stage2Step } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";

type Result = { ok: true; status: "submitted" | "rejected"; reasons: string[] } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string) => ({ ok: false, error }) as const;
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

export async function submitProofAction(stepKey: string, clinicId: string | undefined, form: FormData): Promise<Result> {
  const user = await getCurrentUser();
  if (!user?.role) return fail("Please sign in again.");
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) return fail("Clinic not found.");
  const step = stage2Step(stepKey);
  const spec = PROOF[stepKey];
  if (!step || step.mode !== "debrief" || !spec) return fail("This step doesn't take proof.");

  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) return fail("Clinic not found.");
  const done = await getClinicSteps(db, cid);
  if (done.has(stepKey)) return fail("This step is already verified.");
  if (!stage2Open(stepKey, stage1DoneOf(loaded.clinic, loaded.access, done), done)) return fail("This step isn't open yet.");
  const debrief = loaded.access.find((a) => a.builder.slug === stepKey);
  if (debrief && !debrief.interview?.card) return fail("Finish the debrief and build your setup PDF first.");

  // Answers
  const fields: Record<string, string> = {};
  for (const f of spec.fields) fields[f.key] = String(form.get(`f:${f.key}`) ?? "").trim().slice(0, 2000);
  const blank = spec.fields.filter((f) => !fields[f.key] && !/blank|optional/i.test(f.help ?? ""));
  if (blank.length) return fail(`Please answer: ${blank.map((f) => f.label).join("; ")}`);

  // Screenshots
  const files = form.getAll("shots").filter((x): x is File => x instanceof File && x.size > 0);
  if (files.length < spec.shots.min) return fail(spec.shots.min === 1 ? "Add a screenshot first." : `Add at least ${spec.shots.min} screenshots.`);
  if (files.length > spec.shots.max) return fail(`Up to ${spec.shots.max} screenshot${spec.shots.max === 1 ? "" : "s"}, please.`);
  for (const f of files) {
    if (!(PROOF_TYPES as readonly string[]).includes(f.type)) return fail(`${f.name}: use a PNG or JPG screenshot.`);
    if (f.size > PROOF_MAX_BYTES) return fail(`${f.name} is too big (limit about 3.5 MB). Crop it or save it as a JPG.`);
  }

  const stamp = Date.now();
  const saved: ProofFile[] = [];
  const images: Parameters<typeof checkProof>[0]["images"] = [];
  for (const [i, f] of files.entries()) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const path = `${cid}/${stepKey}/${stamp}-${i + 1}.${EXT[f.type]}`;
    const { error } = await db.storage.from(PROOF_BUCKET).upload(path, bytes, { contentType: f.type, upsert: false });
    if (error) {
      console.error("proof upload:", error.message);
      return fail("Saving the screenshot didn't work. Try again in a minute.");
    }
    saved.push({ path, name: f.name.slice(0, 200), type: f.type });
    images.push({ mediaType: f.type as (typeof PROOF_TYPES)[number], data: Buffer.from(bytes).toString("base64") });
  }

  // AI first pass. If it can't run, VFDA reviews it as usual.
  let ai: ProofCheck | null = null;
  try {
    ai = await checkProof({
      stepName: `${step.name} (${step.real ?? ""})`,
      criteria: spec.criteria,
      fields: spec.fields.map((f) => ({ label: f.label, value: fields[f.key] })),
      images,
    });
  } catch (e) {
    console.error("checkProof:", aiErrorMessage(e));
  }
  const status = ai?.verdict === "reject" ? "rejected" : "submitted";
  const { error } = await db.from("step_proofs").insert({
    clinic_id: cid,
    step_key: stepKey,
    status,
    fields,
    files: saved,
    ai,
    review_note: status === "rejected" ? "Sent back by the automatic check." : null,
    submitted_by: user.id,
  });
  if (error) {
    console.error("step_proofs insert:", error.message);
    return fail("Saving your proof didn't work. Try again in a minute.");
  }
  // A screenshot with patient info or a password isn't kept.
  if (ai?.phi_or_secret) await db.storage.from(PROOF_BUCKET).remove(saved.map((f) => f.path));
  if (status === "submitted")
    void postToSlack(
      `Proof submitted: *${step.name}* (${step.real}) for *${loaded.clinic.name}*${ai ? ` · AI: ${ai.verdict}. ${ai.summary}` : ""}\nVerify it: ${appUrl()}/admin/clinics/${cid}#proofs`,
    );
  revalidatePath("/doctor");
  revalidatePath(`/admin/clinics/${cid}`);
  revalidatePath(`/admin/clinics/${cid}/doctor-view`);
  return { ok: true, status, reasons: status === "rejected" ? (ai?.reasons ?? []) : [] };
}

// VFDA: verify or send back a doctor's proof.
export async function reviewProofAction(proofId: string, decision: "verify" | "reject", form: FormData) {
  const user = await getCurrentUser();
  if (user?.role !== "vfda_admin" || !UUID.test(proofId)) return;
  const db = createAdminClient();
  const proof = await getProof(db, proofId);
  if (!proof) return;
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  if (decision === "reject" && !note) return; // the doctor needs to know what to fix
  const { error } = await db
    .from("step_proofs")
    .update({ status: decision === "verify" ? "verified" : "rejected", review_note: note, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq("id", proofId);
  if (error) {
    console.error("review proof:", error.message);
    return;
  }
  if (decision === "verify")
    await db.from("clinic_steps").upsert({ clinic_id: proof.clinic_id, step_key: proof.step_key, done_by: user.id, done_at: new Date().toISOString() });
  else await db.from("clinic_steps").delete().eq("clinic_id", proof.clinic_id).eq("step_key", proof.step_key);
  revalidatePath(`/admin/clinics/${proof.clinic_id}`);
  revalidatePath(`/admin/clinics/${proof.clinic_id}/doctor-view`);
  revalidatePath("/doctor");
}

// VFDA: a "coach" step (A-3, the live ScreenConnect install) is verified after the live session, or reopened.
export async function coachVerifyAction(clinicId: string, stepKey: string, verified: boolean, form: FormData) {
  const user = await getCurrentUser();
  if (user?.role !== "vfda_admin" || !UUID.test(clinicId) || stage2Step(stepKey)?.mode !== "coach") return;
  const db = createAdminClient();
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  if (verified) {
    await db.from("step_proofs").insert({ clinic_id: clinicId, step_key: stepKey, status: "verified", fields: {}, files: [], ai: null, review_note: note ?? "Verified after the live session.", submitted_by: user.id, reviewed_by: user.id, reviewed_at: new Date().toISOString() });
    await db.from("clinic_steps").upsert({ clinic_id: clinicId, step_key: stepKey, done_by: user.id, done_at: new Date().toISOString() });
  } else {
    await db.from("clinic_steps").delete().eq("clinic_id", clinicId).eq("step_key", stepKey);
  }
  revalidatePath(`/admin/clinics/${clinicId}`);
  revalidatePath(`/admin/clinics/${clinicId}/doctor-view`);
  revalidatePath("/doctor");
}
