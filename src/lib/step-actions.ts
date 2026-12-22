"use server";

// The doctor (or VFDA viewing as the doctor) ticks a Stage 2 / Stage 3 step on or off.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadClinicAccess, stage1DoneOf } from "@/lib/access";
import { getCurrentUser } from "@/lib/auth";
import { clinicQuizzes } from "@/lib/quiz-app";
import { ALL_STEP_KEYS, fieldTrainingDone, getClinicSteps, READINESS_KEY, SHADOW_KEYS, stage2Open, stage2Step, STAGE2_KEYS, STAGE3_KEYS, HIRE, WELCOME_SENT } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";
import { COPIED_CARDS, getTemplate, templateCard } from "@/lib/card-templates";
import { copyTemplateCard, trelloConfigured } from "@/lib/trello";
import { after } from "next/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// back: the page to refresh, when it isn't the dashboard (the Shadow page).
export async function toggleStepAction(stepKey: string, clinicId: string | undefined, base: string, back?: string) {
  const user = await getCurrentUser();
  if (!user?.role) redirect("/login");
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) redirect("/");
  if (base !== "/doctor" && base !== `/admin/clinics/${cid}/doctor-view`) redirect("/");
  if (!ALL_STEP_KEYS.has(stepKey) && stepKey !== READINESS_KEY) redirect(base);
  if (back !== undefined && back !== `${base}/shadow`) back = undefined;

  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) redirect(base);
  const done = await getClinicSteps(db, cid);
  // Same rule as the dashboard: every operation finished, on the linked Trello board, and its field manual downloaded.
  const stage1Done = stage1DoneOf(loaded.clinic, loaded.access, done);
  // Mission 03 opens after all 12 Mission 02 steps AND the readiness check with VFDA.
  const stage2Done = STAGE2_KEYS.every((k) => done.has(k)) && done.has(READINESS_KEY);
  // A step can only be ticked once its stage is open (unticking is always allowed).
  let open = STAGE3_KEYS.includes(stepKey) ? stage1Done && stage2Done && (stepKey !== WELCOME_SENT.key || done.has(HIRE.key)) : stage1Done;
  // Mission 02 opens one step at a time. Only "read" steps are ticked here; debrief steps are done by their
  // self-check and A-3 by VFDA (src/lib/proof-actions.ts), so the doctor can neither tick nor untick them here.
  const s2 = stage2Step(stepKey);
  if (s2) {
    if (s2.mode !== "read" && user.role === "doctor") redirect(base);
    open = stage2Open(stepKey, stage1Done, done);
  }
  // The final interview: the doctor ticks it once they've booked it (all 12 Mission 02 steps done). Mission 03 opens.
  if (stepKey === READINESS_KEY) open = stage1Done && STAGE2_KEYS.every((k) => done.has(k));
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
    // C-1 to C-3: the card is already on the board (copied when Dossier C opens). This re-copy is only a safety
    // net, so it runs after the response: the doctor's tick saves in a second instead of waiting on Trello.
    const boardId = loaded.clinic.trello_board_id;
    if (!error && COPIED_CARDS.has(stepKey) && boardId && trelloConfigured()) {
      after(async () => {
        const t = await getTemplate(db, stepKey);
        if (t) await copyTemplateCard(boardId, templateCard(t), t.cover ?? "blue");
      });
    }
  }
  revalidatePath(base);
  if (back) revalidatePath(back);
}
