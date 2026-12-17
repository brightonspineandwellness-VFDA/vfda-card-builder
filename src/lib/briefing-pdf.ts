import "server-only";

// One Shadow briefing as a PDF for the doctor: 30 minutes with the VA before the drills it leads into.
// Branded like the card PDFs and drill sheets.

import type { BriefingSheet } from "@/lib/ai";
import { muted, Pdf } from "@/lib/pdf-kit";

export type BriefingDoc = {
  number: number;
  total: number;
  week: number;
  weekName: string;
  drills: [number, number];
  sheet: BriefingSheet;
  clinicName: string;
};

const dn = (n: number) => String(n).padStart(2, "0");

export async function briefingPdf(b: BriefingDoc): Promise<Uint8Array> {
  const range = b.drills[0] === b.drills[1] ? `Drill ${dn(b.drills[0])}` : `Drills ${dn(b.drills[0])}-${dn(b.drills[1])}`;
  const pdf = await Pdf.create({
    title: `Briefing ${b.number}`,
    headerTitle: "Virtual Front Desk Academy  ·  Shadow",
    footer: `Virtual Front Desk Academy · ${b.clinicName} · Confidential · Fake patient names only`,
  });
  pdf.text(`Briefing ${b.number} of ${b.total}: ${b.sheet.title}`, { font: "bold", size: 18, gap: 4 });
  pdf.text(`${b.clinicName} · Shadow · Week ${b.week}: ${b.weekName} · 30 minutes · Prepares for ${range}`, { size: 10, color: muted, gap: 8 });
  pdf.box("info", [
    {
      text:
        b.number === 1
          ? `When: right after field training is done, before Drill 01. Then drills run every day and briefings twice a week.`
          : `When: before ${range.replace("Drills", "Drill").split("-")[0]}. Briefings twice a week; drills every day.`,
      size: 10.5,
    },
  ]);

  pdf.heading("1. What you'll go through", { keep: 80 });
  pdf.text(b.sheet.summary, { size: 10.5, gap: 6 });

  pdf.heading("2. Agenda", { keep: 80 });
  pdf.text("5 min: explain the rules", { font: "bold", size: 10.5, gap: 3 });
  pdf.bullets(b.sheet.explain, { size: 10.5 });
  pdf.text("20 min: the 5 scenarios below (about 4 minutes each)", { font: "bold", size: 10.5, gap: 3 });
  pdf.text("5 min: wrap-up questions", { font: "bold", size: 10.5, gap: 6 });

  pdf.heading("3. Scenarios to ask your VA", { keep: 90 });
  pdf.text('Read each one out and let your VA talk it through. Use "Listen for" to check the answer.', { size: 10, color: muted, gap: 6 });
  b.sheet.scenarios.forEach((s, i) => {
    pdf.numbered(i + 1, `Ask: "${s.ask}"`, null, [
      { text: "Listen for", font: "bold", size: 9.5, gap: 2 },
      ...s.listenFor.map((l) => ({ text: `· ${l}`, size: 10, gap: 1 })),
      { text: `Follow-up: "${s.followUp}"`, size: 10, gap: 2 },
    ]);
  });

  if (b.sheet.nextSkills?.length) {
    pdf.heading("Next 3 skills: confirm with your VA", { keep: 90 });
    pdf.text("Suggested from your VA's training results. Keep them or swap any, then write down the final 3: your VA plans them in the next drill.", { size: 10, color: muted, gap: 6 });
    pdf.box("success", b.sheet.nextSkills.map((x, i) => ({ text: `${i + 1}. ${x}`, size: 10.5, gap: 4 })));
  }

  pdf.heading("4. Wrap-up", { keep: 70 });
  pdf.bullets(b.sheet.wrapUp.map((q) => `"${q}"`), { size: 10.5 });
  pdf.text(
    `Next: send your VA the message on Drill ${dn(b.drills[0])}'s sheet. Drills run every day; ${b.number === b.total ? "this was the last briefing." : "the next briefing comes later this week."}`,
    { size: 10.5, gap: 4 },
  );
  return pdf.save();
}
