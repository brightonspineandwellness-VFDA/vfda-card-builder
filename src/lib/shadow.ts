import "server-only";

// Shadow's drills for one office: the base 30-day drills (src/lib/steps.ts), rewritten by Claude to aim at
// what this VA's training program in the quiz app says to tighten and build on. Written once per program
// and kept in shadow_paths (supabase/add-shadow-paths.sql); rewritten if the program changes. Until the VA
// has a program, or if writing fails, the base drills are used.

import { createHash } from "node:crypto";
import { writeShadowDrills } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { drillPdf } from "@/lib/drill-pdf";
import { clinicQuizzes } from "@/lib/quiz-app";
import { createAdminClient } from "@/lib/supabase/server";
import type { Db } from "@/lib/builders";
import type { Program } from "@/lib/quiz-app";
import { BASE_DRILLS, SHADOW, type Drill } from "@/lib/steps";

export type ShadowDrills = { drills: Drill[]; tailored: boolean };

// Bump when the base drills change, so every office's drills are rewritten on their next visit.
const DRILLS_VERSION = 2;

const keyOf = (vaId: string, p: Program) =>
  createHash("sha256")
    .update(JSON.stringify([DRILLS_VERSION, vaId, p.sessions.map((s) => [s.number, s.week, s.focus.title, s.focus.text, s.strength])]))
    .digest("hex")
    .slice(0, 24);

export async function shadowDrills(db: Db, clinicId: string, clinicName: string, va: { id?: string; program?: Program | null } | undefined): Promise<ShadowDrills> {
  const base = { drills: BASE_DRILLS, tailored: false };
  if (!va?.id || !va.program?.sessions.length) return base;
  const key = keyOf(va.id, va.program);
  const saved = await db.from("shadow_paths").select("program_key, drills").eq("clinic_id", clinicId).maybeSingle();
  if (saved.error) return base; // table not created yet
  const row = saved.data as { program_key: string; drills: Drill[] } | null;
  if (row?.program_key === key && row.drills?.length === BASE_DRILLS.length && row.drills.every((d) => Array.isArray(d.look))) return { drills: row.drills, tailored: true };
  try {
    const drills = await writeShadowDrills({
      clinicName,
      weeks: SHADOW.map((w) => ({ name: w.name, count: w.steps.length })),
      base: BASE_DRILLS,
      sessions: va.program.sessions,
    });
    if (drills.length !== BASE_DRILLS.length) return base;
    await db.from("shadow_paths").upsert({ clinic_id: clinicId, program_key: key, drills, created_at: new Date().toISOString() });
    return { drills, tailored: true };
  } catch (e) {
    console.error("shadow drills:", e instanceof Error ? e.message : e);
    return base;
  }
}

// GET one drill's sheet as a PDF (src/lib/drill-pdf.ts). Doctors: their own clinic; VFDA admins: any clinic.
export async function drillPdfResponse(n: number, clinicId?: string): Promise<Response> {
  const user = await getCurrentUser();
  if (!user?.role) return new Response("Please sign in again.", { status: 401 });
  if (clinicId && user.role !== "vfda_admin") return new Response("Not allowed.", { status: 403 });
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !/^[0-9a-f-]{36}$/i.test(cid) || !Number.isInteger(n) || n < 1 || n > BASE_DRILLS.length) return new Response("Not found.", { status: 404 });
  const db = createAdminClient();
  const { data: clinic } = await db.from("clinics").select("name").eq("id", cid).maybeSingle();
  if (!clinic) return new Response("Not found.", { status: 404 });
  const quizzes = await clinicQuizzes(db, cid);
  const { drills } = await shadowDrills(db, cid, clinic.name, quizzes.find((v) => v.program?.sessions.length));
  let w = 0;
  let before = 0;
  while (w < SHADOW.length - 1 && n > before + SHADOW[w].steps.length) before += SHADOW[w++].steps.length;
  const d = drills[n - 1];
  const bytes = await drillPdf({ number: n, total: drills.length, week: w + 1, weekName: SHADOW[w].name, show: d.show, pass: d.pass, look: d.look ?? [], clinicName: clinic.name });
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Drill ${String(n).padStart(2, "0")}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
