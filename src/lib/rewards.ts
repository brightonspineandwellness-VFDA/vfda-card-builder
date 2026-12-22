import "server-only";

// Downloads earned on the dashboard: the "mission cleared" share card (PNG) and the VA's certificate (PDF).
// Each is only given once it's earned. Doctors: their own clinic; VFDA admins: any clinic.

import { loadClinicAccess } from "@/lib/access";
import { getCurrentUser } from "@/lib/auth";
import { isCore } from "@/lib/builders";
import { certificatePdf } from "@/lib/certificate-pdf";
import { clinicQuizzes } from "@/lib/quiz-app";
import { shareCardImage } from "@/lib/share-card";
import { fieldTrainingDone, getClinicSteps, hiredAndWelcomed, QUIZ_WEEKS, SHADOW_KEYS, STAGE2_KEYS, vaBadgesOf, weekDone } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";

const OP_NAMES = ["Fluent", "Protocol", "Recon", "Phantom", "Rendezvous", "Checkpoint", "Endgame"];

async function progress(clinicId?: string) {
  const user = await getCurrentUser();
  if (!user?.role) return { error: new Response("Please sign in again.", { status: 401 }) };
  if (clinicId && user.role !== "vfda_admin") return { error: new Response("Not allowed.", { status: 403 }) };
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !/^[0-9a-f-]{36}$/i.test(cid)) return { error: new Response("Not found.", { status: 404 }) };
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) return { error: new Response("Not found.", { status: 404 }) };
  const [steps, quizzes] = await Promise.all([getClinicSteps(db, cid), clinicQuizzes(db, cid)]);
  const core = loaded.access.filter((a) => isCore(a.builder));
  const s1 = core.filter((a) => a.status === "pushed").length;
  const s2 = STAGE2_KEYS.filter((k) => steps.has(k)).length;
  const ob = QUIZ_WEEKS.filter((w) => weekDone(quizzes, w.week)).length;
  const s3 = (hiredAndWelcomed(steps) ? 1 : 0) + ob;
  const s3Total = 1 + QUIZ_WEEKS.length;
  return {
    clinicName: loaded.clinic.name,
    cleared: [core.length > 0 && s1 === core.length, s2 === STAGE2_KEYS.length, s3 === s3Total],
    done: s1 + s2 + s3,
    total: core.length + STAGE2_KEYS.length + s3Total,
    operations: OP_NAMES.filter((_, i) => core[i]?.status === "pushed"),
    steps,
    vaName: quizzes[0]?.name ?? "Your VA",
    fieldDone: fieldTrainingDone(quizzes),
  };
}

export async function shareCardResponse(mission: number, clinicId?: string): Promise<Response> {
  if (![1, 2, 3].includes(mission)) return new Response("Not found.", { status: 404 });
  const p = await progress(clinicId);
  if ("error" in p) return p.error!;
  if (!p.cleared.slice(0, mission).every(Boolean)) return new Response("This mission isn't cleared yet.", { status: 403 });
  const img = await shareCardImage({ office: p.clinicName, mission: mission as 1 | 2 | 3, done: p.done, total: p.total });
  return new Response(img.body, {
    headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="Mission ${mission} cleared.png"`, "Cache-Control": "private, no-store" },
  });
}

export async function certificateResponse(clinicId?: string): Promise<Response> {
  const p = await progress(clinicId);
  if ("error" in p) return p.error!;
  if (!SHADOW_KEYS.every((k) => p.steps.has(k))) return new Response("The certificate unlocks when Shadow is complete.", { status: 403 });
  const badges = vaBadgesOf(p.fieldDone, p.steps).filter((b) => b.earned);
  const bytes = await certificatePdf({
    vaName: p.vaName,
    clinicName: p.clinicName,
    date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }),
    vaBadges: badges.map((b) => ({ name: b.name, sub: b.sub })),
    operations: p.operations,
  });
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Certificate - ${p.vaName.replace(/[^\w .-]/g, "")}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
