import "server-only";

// Shadow for one office: its 18 drills and the 8 briefings that prepare for them.
// - Drills: the base 30-day drills (src/lib/steps.ts), rewritten by Claude to aim at what this VA's training
//   program in the quiz app says to tighten and build on. Base drills until the VA has a program.
// - Briefings: written by Claude for the drills each one leads into (steps.ts BRIEFINGS), using the VA's
//   quiz results on those topics when there are any.
// Both are written once and kept in shadow_paths (supabase/add-shadow-paths.sql); rewritten if the program
// or the base drills change (DRILLS_VERSION).

import { createHash } from "node:crypto";
import { writeBriefing, writeShadowDrills, type BriefingSheet } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import type { Db } from "@/lib/builders";
import { briefingPdf } from "@/lib/briefing-pdf";
import { drillPdf } from "@/lib/drill-pdf";
import { clinicQuizzes, type Program } from "@/lib/quiz-app";
import { BASE_DRILLS, BRIEFINGS, SHADOW, type Drill } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";

export type ShadowPlan = { drills: Drill[]; briefings: (BriefingSheet | null)[]; saved: boolean };
type Va = { id?: string; program?: Program | null } | undefined;
type Row = { program_key: string; drills: Drill[]; briefings: (BriefingSheet | null)[] | null };

// Bump when the base drills or briefing layout change, so every office's Shadow is rewritten on its next visit.
const DRILLS_VERSION = 4;

const keyOf = (va: Va) =>
  createHash("sha256")
    .update(JSON.stringify([DRILLS_VERSION, va?.id ?? null, va?.program?.sessions.map((s) => [s.number, s.week, s.focus.title, s.focus.text, s.strength]) ?? null]))
    .digest("hex")
    .slice(0, 24);

const drillsOk = (d: Drill[] | undefined) => !!d && d.length === BASE_DRILLS.length && d.every((x) => Array.isArray(x.look));

async function loadRow(db: Db, clinicId: string): Promise<Row | null | "no-table"> {
  const saved = await db.from("shadow_paths").select("program_key, drills, briefings").eq("clinic_id", clinicId).maybeSingle();
  if (saved.error) return "no-table"; // the table (or its briefings column) isn't there yet
  return saved.data as Row | null;
}

async function makeBriefing(clinicName: string, drills: Drill[], va: Va, n: number): Promise<BriefingSheet | null> {
  const b = BRIEFINGS[n - 1];
  try {
    return await writeBriefing({
      clinicName,
      number: b.number,
      week: b.week,
      drills: drills.slice(b.drills[0] - 1, b.drills[1]).map((d, i) => ({ n: b.drills[0] + i, ...d })),
      sessions: va?.program?.sessions ?? [],
    });
  } catch (e) {
    console.error(`shadow briefing ${n}:`, e instanceof Error ? e.message : e);
    return null;
  }
}

// The office's drills and briefings, writing whatever isn't written yet (first visit: up to a minute or two).
export async function shadowPlan(db: Db, clinicId: string, clinicName: string, va: Va): Promise<ShadowPlan> {
  const row = await loadRow(db, clinicId);
  if (row === "no-table") return { drills: BASE_DRILLS, briefings: BRIEFINGS.map(() => null), saved: false };
  const key = keyOf(va);
  let drills = row?.program_key === key && drillsOk(row.drills) ? row.drills : null;
  let briefings = drills && row?.briefings?.length === BRIEFINGS.length ? row.briefings : BRIEFINGS.map(() => null);
  if (!drills) {
    drills = BASE_DRILLS;
    if (va?.program?.sessions.length) {
      try {
        const written = await writeShadowDrills({ clinicName, weeks: SHADOW.map((w) => ({ name: w.name, count: w.steps.length })), base: BASE_DRILLS, sessions: va.program.sessions });
        if (drillsOk(written)) drills = written;
      } catch (e) {
        console.error("shadow drills:", e instanceof Error ? e.message : e);
      }
    }
  }
  const missing = briefings.map((b, i) => (b ? null : i + 1)).filter((n): n is number => n !== null);
  if (missing.length) {
    const made = await Promise.all(missing.map((n) => makeBriefing(clinicName, drills!, va, n)));
    briefings = briefings.map((b, i) => b ?? made[missing.indexOf(i + 1)] ?? null);
  }
  if (!row || row.program_key !== key || missing.length) {
    await db.from("shadow_paths").upsert({ clinic_id: clinicId, program_key: key, drills, briefings, created_at: new Date().toISOString() });
  }
  return { drills, briefings, saved: true };
}

async function authorize(clinicId?: string) {
  const user = await getCurrentUser();
  if (!user?.role) return { error: new Response("Please sign in again.", { status: 401 }) };
  if (clinicId && user.role !== "vfda_admin") return { error: new Response("Not allowed.", { status: 403 }) };
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !/^[0-9a-f-]{36}$/i.test(cid)) return { error: new Response("Not found.", { status: 404 }) };
  const db = createAdminClient();
  const { data: clinic } = await db.from("clinics").select("name").eq("id", cid).maybeSingle();
  if (!clinic) return { error: new Response("Not found.", { status: 404 }) };
  const quizzes = await clinicQuizzes(db, cid);
  const plan = await shadowPlan(db, cid, clinic.name, quizzes.find((v) => v.program?.sessions.length));
  return { plan, clinicName: clinic.name as string };
}

const pdfResponse = (bytes: Uint8Array, name: string) =>
  new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "private, no-store" } });

const weekOf = (n: number) => {
  let before = 0;
  for (const [i, w] of SHADOW.entries()) {
    if (n <= before + w.steps.length) return { week: i + 1, name: w.name };
    before += w.steps.length;
  }
  return { week: SHADOW.length, name: SHADOW.at(-1)!.name };
};

// GET one drill's sheet as a PDF (src/lib/drill-pdf.ts). Doctors: their own clinic; VFDA admins: any clinic.
export async function drillPdfResponse(n: number, clinicId?: string): Promise<Response> {
  if (!Number.isInteger(n) || n < 1 || n > BASE_DRILLS.length) return new Response("Not found.", { status: 404 });
  const a = await authorize(clinicId);
  if ("error" in a) return a.error!;
  const d = a.plan.drills[n - 1];
  const w = weekOf(n);
  const bytes = await drillPdf({ number: n, total: a.plan.drills.length, week: w.week, weekName: w.name, show: d.show, pass: d.pass, look: d.look ?? [], clinicName: a.clinicName });
  return pdfResponse(bytes, `Drill ${String(n).padStart(2, "0")}.pdf`);
}

// GET one briefing as a PDF (src/lib/briefing-pdf.ts), written now if it wasn't yet.
export async function briefingPdfResponse(n: number, clinicId?: string): Promise<Response> {
  if (!Number.isInteger(n) || n < 1 || n > BRIEFINGS.length) return new Response("Not found.", { status: 404 });
  const a = await authorize(clinicId);
  if ("error" in a) return a.error!;
  const sheet = a.plan.briefings[n - 1];
  if (!sheet) return new Response("This briefing couldn't be written just now. Reload in a minute.", { status: 503 });
  const b = BRIEFINGS[n - 1];
  const bytes = await briefingPdf({ ...b, total: BRIEFINGS.length, weekName: SHADOW[b.week - 1].name, sheet, clinicName: a.clinicName });
  return pdfResponse(bytes, `Briefing ${n}.pdf`);
}
