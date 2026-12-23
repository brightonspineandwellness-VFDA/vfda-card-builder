"use server";

// Test controls for VFDA's test office (clinics named "TEST Clinic…" only, src/lib/test-mode.ts): put the office at the start of
// any section, complete or undo single parts, and switch the Demo VA results on, so every section can be tested.

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { DEMO_M1, DEMO_QUIZ_KEY, HIRE, WELCOME_SENT, READINESS_KEY, SHADOW_KEYS, STAGE2, STAGE2_KEYS, STAGE3_KEYS } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";
import { copyDossierCCards } from "@/lib/trello";
import { DEMO_W1_KEY, demoOpKey, isTestClinic } from "@/lib/test-mode";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Result = { ok: true; data: null } | { ok: false; error: string };
const okd = { ok: true, data: null } as const;
const fail = (error: string) => ({ ok: false, error }) as const;

async function testOffice(clinicId: string) {
  const user = await getCurrentUser();
  if (user?.role !== "vfda_admin" || !UUID.test(clinicId)) return null;
  const db = createAdminClient();
  const { data: clinic } = await db.from("clinics").select("id, name").eq("id", clinicId).maybeSingle();
  if (!clinic || !isTestClinic(clinic)) return null;
  return { db, userId: user.id };
}

// Every step key these controls manage (never the doctor's sealed operations or real cards).
const MANAGED = [DEMO_M1, DEMO_QUIZ_KEY, DEMO_W1_KEY, ...STAGE2_KEYS, READINESS_KEY, ...STAGE3_KEYS, ...SHADOW_KEYS];

export type Checkpoint = "m1" | "A" | "B" | "C" | "final" | "hire" | "w1" | "w2" | "shadow";
const dossierKeys = (codes: string[]) => STAGE2.filter((d) => codes.includes(d.code)).flatMap((d) => d.steps.map((s) => s.key));

// Puts the test office at the start of one section: everything before it done, everything from it on cleared,
// with the debrief chats from that point deleted so they start fresh. "m1" resets the whole office (every chat
// and card in the app; cards already on Trello stay there).
export async function jumpToAction(clinicId: string, to: Checkpoint): Promise<Result> {
  const t = await testOffice(clinicId);
  if (!t) return fail("Test controls only work on test clinics (name starts with 'TEST Clinic').");
  const { db } = t;
  const order: Checkpoint[] = ["m1", "A", "B", "C", "final", "hire", "w1", "w2", "shadow"];
  const at = order.indexOf(to);
  if (at < 0) return fail("Unknown section.");
  const keep: string[] = [];
  if (at >= 1) keep.push(DEMO_M1);
  if (at >= 2) keep.push(...dossierKeys(["A"]));
  if (at >= 3) keep.push(...dossierKeys(["B"]));
  if (at >= 4) keep.push(...dossierKeys(["C"]));
  if (at >= 5) keep.push(READINESS_KEY);
  if (at >= 6) keep.push(HIRE.key, WELCOME_SENT.key);
  if (to === "w2") keep.push(DEMO_W1_KEY);
  if (to === "shadow") keep.push(DEMO_QUIZ_KEY);

  if (to === "m1") {
    const { error } = await db.from("clinic_steps").delete().eq("clinic_id", clinicId);
    if (error) return fail(error.message);
    const { error: e2 } = await db.from("interviews").delete().eq("clinic_id", clinicId);
    if (e2) return fail(e2.message);
    // Day one: self-check records, Dead Drop files and Shadow drills go too, so nothing from a past run shows as done.
    for (const table of ["step_proofs", "clinic_documents", "shadow_paths"]) {
      const { error: e3 } = await db.from(table).delete().eq("clinic_id", clinicId);
      if (e3) return fail(e3.message);
    }
  } else {
    const { error } = await db.from("clinic_steps").delete().eq("clinic_id", clinicId).in("step_key", MANAGED);
    if (error) return fail(error.message);
    // Debrief chats from this section on start fresh.
    const fresh = to === "A" ? dossierKeys(["A", "B", "C"]) : to === "B" ? dossierKeys(["B", "C"]) : to === "C" ? dossierKeys(["C"]) : [];
    if (fresh.length) {
      const { data: builders } = await db.from("builders").select("id").eq("kind", "safehouse").in("slug", fresh);
      const ids = (builders ?? []).map((b: { id: string }) => b.id);
      if (ids.length) {
        const { error: e2 } = await db.from("interviews").delete().eq("clinic_id", clinicId).in("builder_id", ids);
        if (e2) return fail(e2.message);
      }
    }
  }
  if (keep.length) {
    const { error } = await db.from("clinic_steps").upsert(
      keep.map((k) => ({ clinic_id: clinicId, step_key: k, done_by: t.userId })),
      { onConflict: "clinic_id,step_key", ignoreDuplicates: true },
    );
    if (error) return fail(error.message);
  }
  // From Dossier C on, its 3 VFDA cards are on the office's board.
  if (at >= 4) await copyDossierCCards(db, clinicId);
  refresh();
  return okd;
}

// One Mission 01 operation marked done (or undone) without building it, and the next one opened.
export async function opCompleteAction(clinicId: string, slug: string, nextBuilderId: string | null, on: boolean): Promise<Result> {
  const t = await testOffice(clinicId);
  if (!t) return fail("Test controls only work on test clinics (name starts with 'TEST Clinic').");
  const key = demoOpKey(slug);
  if (on) {
    const { error } = await t.db.from("clinic_steps").upsert({ clinic_id: clinicId, step_key: key, done_by: t.userId }, { onConflict: "clinic_id,step_key", ignoreDuplicates: true });
    if (error) return fail(error.message);
    if (nextBuilderId && UUID.test(nextBuilderId))
      await t.db.from("clinic_builders").upsert({ clinic_id: clinicId, builder_id: nextBuilderId, override: "open", updated_at: new Date().toISOString() }, { onConflict: "clinic_id,builder_id" });
  } else {
    const { error } = await t.db.from("clinic_steps").delete().eq("clinic_id", clinicId).eq("step_key", key);
    if (error) return fail(error.message);
  }
  refresh();
  return okd;
}

// Mission 03 parts and the Shadow, one at a time.
export async function m3PartAction(clinicId: string, part: "hire" | "w1" | "w2" | "shadow", on: boolean): Promise<Result> {
  const t = await testOffice(clinicId);
  if (!t) return fail("Test controls only work on test clinics (name starts with 'TEST Clinic').");
  const set = async (keys: string[], add: string[]) => {
    const { error } = await t.db.from("clinic_steps").delete().eq("clinic_id", clinicId).in("step_key", keys);
    if (error) return error.message;
    if (add.length) {
      const { error: e2 } = await t.db.from("clinic_steps").upsert(add.map((k) => ({ clinic_id: clinicId, step_key: k, done_by: t.userId })), { onConflict: "clinic_id,step_key", ignoreDuplicates: true });
      if (e2) return e2.message;
    }
    return null;
  };
  const quiz = [DEMO_QUIZ_KEY, DEMO_W1_KEY];
  const err =
    part === "hire"
      ? await set([HIRE.key, WELCOME_SENT.key], on ? [HIRE.key, WELCOME_SENT.key] : [])
      : part === "w1"
        ? await set(quiz, on ? [DEMO_W1_KEY] : [])
        : part === "w2"
          ? await set(quiz, on ? [DEMO_QUIZ_KEY] : [DEMO_W1_KEY])
          : await set(SHADOW_KEYS, on ? SHADOW_KEYS : []);
  if (err) return fail(err);
  refresh();
  return okd;
}
