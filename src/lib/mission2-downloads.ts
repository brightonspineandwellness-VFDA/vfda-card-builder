import "server-only";

import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument } from "pdf-lib";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadClinicAccess, resolveEntry } from "@/lib/access";
import { cardPdf } from "@/lib/card-pdf";
import { KICKOFF_EMAIL_SLUG, savedKickoffEmail } from "@/lib/kickoff-email";
import { getClinicSteps, READINESS_KEY, STAGE2, STAGE2_KEYS } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;
const fail = (status: number, msg: string) => new Response(msg, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
const fileName = (s: string) => s.replace(/[^A-Za-z0-9 ._-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

// Doctors: their own clinic. VFDA admins: the clinic in the "view as doctor" URL.
async function who(clinicId?: string) {
  const user = await getCurrentUser();
  if (!user?.role) return { error: fail(401, "Please sign in again.") } as const;
  if (clinicId && user.role !== "vfda_admin") return { error: fail(403, "Not allowed.") } as const;
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) return { error: fail(404, "Clinic not found.") } as const;
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  if (!loaded) return { error: fail(404, "Clinic not found.") } as const;
  return { user, cid, db, loaded } as const;
}

// One PDF per dossier: every setup PDF of that dossier's debriefs, in order. Dossier C's read steps are Trello cards
// (no PDF), so C is the C-4 setup PDF. The welcome email is its own Word file (below), never in here.
export async function dossierPdfResponse(code: string, clinicId?: string) {
  const w = await who(clinicId);
  if ("error" in w) return w.error;
  const group = STAGE2.find((g) => g.code === code.toUpperCase());
  if (!group) return fail(404, "Dossier not found.");
  const merged = await PDFDocument.create();
  for (const step of group.steps.filter((s) => s.mode !== "read")) {
    const entry = resolveEntry(w.loaded.access, step.key);
    const card = entry?.interview?.card;
    if (!entry || !card) continue;
    const bytes = await cardPdf({ card, clinicName: w.loaded.clinic.name, builderName: entry.builder.name, draft: false, planner: true, safehouse: true, review: null });
    const doc = await PDFDocument.load(bytes);
    for (const page of await merged.copyPages(doc, doc.getPageIndices())) merged.addPage(page);
  }
  if (!merged.getPageCount()) return fail(404, "Nothing to download yet: finish a debrief in this dossier first.");
  const out = await merged.save();
  return new Response(new Blob([out as BlobPart], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName(`VFDA - ${w.loaded.clinic.name} - Dossier ${group.code} ${group.name}`)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

// The C-4 welcome email as a Word file the doctor edits (fill the [brackets]) and sends their VA when they hire.
export async function welcomeEmailDocxResponse(clinicId?: string) {
  const w = await who(clinicId);
  if ("error" in w) return w.error;
  const entry = resolveEntry(w.loaded.access, KICKOFF_EMAIL_SLUG);
  const email = entry?.interview ? savedKickoffEmail(entry.interview.messages) : null;
  if (!email) return fail(404, "Write your welcome email first (Dossier C-4).");
  // **bold** spans from the draft become bold runs; everything else is plain text, one paragraph per line.
  const runs = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => (t.startsWith("**") && t.endsWith("**") ? new TextRun({ text: t.slice(2, -2), bold: true }) : new TextRun(t)));
  const doc = new Document({
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [
      {
        children: [
          new Paragraph({ children: [new TextRun({ text: "Subject: ", bold: true }), new TextRun(email.subject)], spacing: { after: 240 } }),
          ...email.body.split(/\r?\n/).map((line) => new Paragraph({ children: runs(line.replace(/^[-*] /, "• ")), alignment: AlignmentType.LEFT })),
        ],
      },
    ],
  });
  const buf = await Packer.toBuffer(doc);
  return new Response(new Blob([new Uint8Array(buf)]), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Welcome email for your VA - ${fileName(w.loaded.clinic.name)}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

// The final-interview calendar sends the doctor here after they book (GHL: redirect after booking). With all 12
// Mission 02 steps done, booking ticks "Final interview with Dr. Matt" and Mission 03 opens. Then back to the board.
export async function finalInterviewBooked(base: string, clinicId?: string): Promise<never> {
  const w = await who(clinicId);
  if (!("error" in w)) {
    const done = await getClinicSteps(w.db, w.cid);
    if (STAGE2_KEYS.every((k) => done.has(k)) && !done.has(READINESS_KEY)) {
      const now = new Date().toISOString();
      await w.db.from("step_proofs").insert({ clinic_id: w.cid, step_key: READINESS_KEY, status: "verified", fields: {}, files: [], ai: null, review_note: "Booked the final interview", submitted_by: w.user.id, reviewed_by: w.user.id, reviewed_at: now });
      await w.db.from("clinic_steps").upsert({ clinic_id: w.cid, step_key: READINESS_KEY, done_by: w.user.id, done_at: now });
    }
  }
  redirect(`${base}#mission-03`);
}
