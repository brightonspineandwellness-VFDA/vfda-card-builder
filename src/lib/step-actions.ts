"use server";

// The doctor (or VFDA viewing as the doctor) ticks a Stage 2 / Stage 3 step on or off.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadClinicAccess } from "@/lib/access";
import { getCurrentUser } from "@/lib/auth";
import { isCore } from "@/lib/builders";
import { clinicQuizzes } from "@/lib/quiz-app";
import { DEMO_M1, ALL_STEP_KEYS, fieldTrainingDone, getClinicSteps, sealedKey, SHADOW_KEYS, STAGE2, STAGE2_KEYS, STAGE3_KEYS } from "@/lib/steps";
import { canPushToTrello } from "@/lib/trello";
import { createAdminClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// back: the page to refresh, when it isn't the dashboard (the Shadow page).
export async function toggleStepAction(stepKey: string, clinicId: string | undefined, base: string, back?: string) {
  const user = await getCurrentUser();
  if (!user?.role) redirect("/login");
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) redirect("/");
  if (base !== "/doctor" && base !== `/admin/clinics/${cid}/doctor-view`) redirect("/");
  if (!ALL_STEP_KEYS.has(stepKey)) redirect(base);
  if (back !== undefined && back !== `${base}/shadow`) back = undefined;

  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) redirect(base);
  const core = loaded.access.filter((a) => isCore(a.builder));
  const done = await getClinicSteps(db, cid);
  // Same rule as the dashboard: every operation finished, on the linked Trello board, and its field manual downloaded.
  const onTrello = (a: (typeof core)[number]) => !loaded.clinic.trello_board_id || !canPushToTrello(a.builder) || !!a.interview?.trello_card_url;
  const stage1Done = done.has(DEMO_M1) || (core.length > 0 && core.every((a) => a.status === "pushed" && done.has(sealedKey(a.builder.slug)) && onTrello(a)));
  const stage2Done = STAGE2_KEYS.every((k) => done.has(k));
  // A step can only be ticked once its stage is open (unticking is always allowed).
  let open = STAGE3_KEYS.includes(stepKey) ? stage1Done && stage2Done : stage1Done;
  // Mission 02's dossiers open one after another.
  const di = STAGE2.findIndex((d) => d.steps.some((x) => x.key === stepKey));
  if (di > 0) open = open && STAGE2.slice(0, di).every((d) => d.steps.every((x) => done.has(x.key)));
  const si = SHADOW_KEYS.indexOf(stepKey);
  if (si >= 0) {
    // Shadow: one day at a time, after field training (all quizzes). Only the last passed day can be unpassed.
    const passed = SHADOW_KEYS.filter((k) => done.has(k)).length;
    if (done.has(stepKey) && si !== passed - 1) redirect(back ?? base);
    open = si === passed && SHADOW_KEYS.slice(0, si).every((k) => done.has(k)) && fieldTrainingDone(await clinicQuizzes(db, cid));
  }

  if (done.has(stepKey)) {
    const { error } = await db.from("clinic_steps").delete().eq("clinic_id", cid).eq("step_key", stepKey);
    if (error) console.error("untick step:", error.message);
  } else if (open) {
    const { error } = await db.from("clinic_steps").upsert({ clinic_id: cid, step_key: stepKey, done_by: user.id, done_at: new Date().toISOString() });
    if (error) console.error("tick step:", error.message);
  }
  revalidatePath(base);
  if (back) revalidatePath(back);
}
