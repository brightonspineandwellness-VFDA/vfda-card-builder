import "server-only";
import { noCodes } from "@/lib/no-codes";

// A finished card as a branded PDF: the VFDA logo and "Virtual Front Desk
// Academy" on every page, the card's description, then its checklists with
// empty check boxes the VA can tick on paper.

import type { CardDraft } from "@/lib/builders";
import { rgb } from "pdf-lib";
import { muted, Pdf, SIDE } from "@/lib/pdf-kit";

const REVIEW = {
  name: "REVIEW AND APPROVAL",
  items: ["This card is ready for VFDA review", "This is reviewed and completed by the practice owner"],
};

// Markdown-lite: "## heading", "- bullet", "1. item", **bold** markers dropped.
function description(pdf: Pdf, md: string) {
  const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/`([^`]+)`/g, "$1").trim();
  const paras = md.replace(/\r/g, "").split("\n");
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) pdf.bullets(bullets.map(plain));
    bullets = [];
  };
  for (const raw of paras) {
    const line = raw.trim();
    const h = line.match(/^#{1,4}\s+(.*)$/);
    const b = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (h) {
      flush();
      pdf.heading(plain(h[1]), { keep: 60 });
    } else if (b) bullets.push(b[1]);
    else if (!line) flush();
    else {
      flush();
      pdf.text(plain(line), { size: 10, gap: 5 });
    }
  }
  flush();
}

function checklist(pdf: Pdf, name: string, items: string[]) {
  pdf.heading(name, { keep: 70 });
  for (const item of items) {
    const lh = pdf.lineHeight(10);
    if (lh + 4 > pdf.room) pdf.newPage();
    pdf.page.drawRectangle({ x: SIDE + 2, y: pdf.y - lh + 3.5, width: 8, height: 8, borderColor: muted, borderWidth: 0.8 });
    pdf.text(item, { size: 10, indent: 18, gap: 4 });
  }
}

// planner: a monthly Social Media and Marketing plan (no VFDA review checklist; its checklists are the VA's weeks).
// review: what VFDA's check found on this exact card (gaps, answers that don't match, safety items).
export type PdfReview = { critical: string[]; conflicts: string[]; notes: string[] };

function reviewSection(pdf: Pdf, r: PdfReview) {
  if (!r.critical.length && !r.conflicts.length && !r.notes.length) return;
  pdf.heading("VFDA review: to go over with VFDA", { keep: 80 });
  pdf.text("Found when this card was checked. None of these stop the card; VFDA will go over them with you.", { size: 10, color: muted, gap: 6 });
  const group = (title: string, items: string[]) => {
    if (!items.length) return;
    pdf.text(title, { font: "bold", size: 11, gap: 4 });
    pdf.bullets(items);
  };
  group("Safety items VFDA will help you set up", r.critical);
  group("Answers that don't match", r.conflicts);
  group("Gaps and notes", r.notes);
}

export async function cardPdf(input: {
  card: CardDraft;
  clinicName: string;
  builderName: string;
  draft: boolean;
  planner?: boolean;
  safehouse?: boolean; // a Mission 02 setup guide: its checklists are the doctor's, not the VA's
  review?: PdfReview | null;
}): Promise<Uint8Array> {
  const pdf = await Pdf.create({
    title: input.card.title,
    headerTitle: input.draft ? "Virtual Front Desk Academy  ·  DRAFT" : "Virtual Front Desk Academy",
    footer: `Virtual Front Desk Academy · ${input.clinicName} · Confidential`,
  });
  const date = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  pdf.text(input.card.title, { font: "bold", size: 17, gap: 4 });
  pdf.text(`${input.clinicName} · ${input.builderName} · ${date}`, { size: 10, color: muted, gap: 8 });
  if (input.draft)
    pdf.text("DRAFT: this card hasn't passed VFDA's completeness check yet. Don't train your VA on it until it's finished.", {
      font: "bold",
      size: 10,
      color: rgb(0.72, 0.11, 0.11),
      gap: 8,
    });
  if (input.card.description.trim()) description(pdf, noCodes(input.card.description));
  const lists = input.card.checklists.filter((c) => c.name.trim().toUpperCase() !== REVIEW.name);
  if (input.planner && lists.length) pdf.heading(input.safehouse ? "Checklist: tick each one when it's done" : "VA checklist: tick each one when it's done", { keep: 60 });
  for (const c of lists) checklist(pdf, c.name, c.items.map(noCodes));
  if (input.review) reviewSection(pdf, input.review);
  if (!input.planner) checklist(pdf, REVIEW.name, REVIEW.items);
  return pdf.save();
}
