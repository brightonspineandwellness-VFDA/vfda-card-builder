import "server-only";

import { getCurrentUser } from "@/lib/auth";
import { loadClinicAccess, resolveEntry, runNoun, sopTitle } from "@/lib/access";
import { isChat, isCore, isSafehouse } from "@/lib/builders";
import { pdfKey, sealedKey } from "@/lib/steps";
import { cardPdf } from "@/lib/card-pdf";
import { qualityPassed } from "@/lib/quality";
import { createAdminClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;

// What the passing check found on this exact card, for the PDF's VFDA review section.
function reviewOf(i: Parameters<typeof qualityPassed>[0]) {
  if (!i || !qualityPassed(i)) return null;
  const q = i.quality!;
  return { critical: q.critical ?? [], conflicts: q.conflicts ?? [], notes: q.notes ?? [] };
}

const fail = (status: number, msg: string) => new Response(msg, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

// GET the card as a branded PDF. Doctors: their own clinic, unlocked cards.
// VFDA admins: any clinic (clinicId from the "view as doctor" URL). Downloading a finished operation's PDF
// seals it, whether the doctor downloads it or VFDA does in View as doctor (which behaves exactly like the doctor).
export async function cardPdfResponse(slug: string, clinicId?: string) {
  const user = await getCurrentUser();
  if (!user?.role) return fail(401, "Please sign in again.");
  if (clinicId && user.role !== "vfda_admin") return fail(403, "Not allowed.");
  const cid = user.role === "doctor" ? user.clinicId : clinicId;
  if (!cid || !UUID.test(cid)) return fail(404, "Clinic not found.");
  const db = createAdminClient();
  const loaded = await loadClinicAccess(db, cid);
  const entry = loaded ? resolveEntry(loaded.access, slug) : null;
  if (!loaded || !entry) return fail(404, "Card not found.");
  if (user.role === "doctor" && entry.status === "locked") return fail(403, "This card is locked.");
  const card = entry.interview?.card;
  if (!card) return fail(404, "Build the card first.");

  const planner = isChat(entry.builder); // plans and safehouse setup PDFs: no draft mark, no review checklist
  const draft = !planner && !qualityPassed(entry.interview);
  const assignment = entry.builder.repeatable && entry.interview ? sopTitle(entry.interview, runNoun(entry.builder)) : entry.builder.name;
  const bytes = await cardPdf({ card, clinicName: loaded.clinic.name, builderName: entry.builder.repeatable ? entry.builder.name : assignment, draft, planner, safehouse: isSafehouse(entry.builder), review: reviewOf(entry.interview) });
  const base =
    `VFDA - ${loaded.clinic.name} - ${assignment}${draft ? " - DRAFT" : ""}`
      .replace(/[^A-Za-z0-9 ._-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "VFDA card";
  // A cleared operation is locked for the doctor once they download its PDF (VFDA can reopen it).
  if (isCore(entry.builder) && entry.status === "pushed" && !draft) {
    await db.from("clinic_steps").upsert({ clinic_id: cid, step_key: sealedKey(entry.builder.slug), done_by: user.id }, { onConflict: "clinic_id,step_key", ignoreDuplicates: true });
  }
  // A setup guide: remember the download so the card page shows the next step on the doctor's next visit.
  if (isSafehouse(entry.builder)) {
    await db.from("clinic_steps").upsert({ clinic_id: cid, step_key: pdfKey(entry.builder.slug), done_by: user.id }, { onConflict: "clinic_id,step_key", ignoreDuplicates: true });
  }
  return new Response(new Blob([bytes as BlobPart], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${base}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
