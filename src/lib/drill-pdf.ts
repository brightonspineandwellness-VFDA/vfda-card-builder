import "server-only";

// One Shadow drill as a one-page PDF for the doctor: the message to send the VA, what they show,
// what to look for, when it passes, and what to do if it isn't there yet. Branded like the card PDFs.

import { PDFDocument } from "pdf-lib";
import { muted, Pdf } from "@/lib/pdf-kit";

export type DrillSheet = {
  number: number; // 1-18
  total: number;
  week: number;
  weekName: string;
  show: string;
  pass: string;
  look: string[];
  clinicName: string;
};

// One page when it fits: redrawn a little smaller if a long drill spills onto a second page.
export async function drillPdf(d: DrillSheet): Promise<Uint8Array> {
  let bytes = await draw(d, 1);
  for (const k of [0.94, 0.88]) {
    if ((await PDFDocument.load(bytes)).getPageCount() <= 1) break;
    bytes = await draw(d, k);
  }
  return bytes;
}

async function draw(d: DrillSheet, scale: number): Promise<Uint8Array> {
  const n = String(d.number).padStart(2, "0");
  const pdf = await Pdf.create({
    title: `Drill ${n}`,
    headerTitle: "Virtual Front Desk Academy  ·  Shadow",
    footer: `Virtual Front Desk Academy · ${d.clinicName} · Confidential`,
    scale,
  });
  pdf.text(`Drill ${n} of ${d.total}`, { font: "bold", size: 20, gap: 4 });
  pdf.text(`${d.clinicName} · Shadow · Week ${d.week}: ${d.weekName}`, { size: 10, color: muted, gap: 10 });
  pdf.text("About 10 minutes for you: send the message, watch the Loom, pass it on your dashboard.", { size: 10.5, gap: 4 });

  pdf.heading("1. Send this to your VA", { keep: 110 });
  pdf.text("Post it in your end-of-day Slack channel the day before.", { size: 10, color: muted, gap: 6 });
  pdf.box("info", [
    { text: `Tomorrow's drill (Drill ${n} of ${d.total}):`, font: "bold", size: 10.5, gap: 4 },
    { text: d.show, size: 10.5, gap: 6 },
    { text: "Record a short Loom (under 5 minutes) and post the link in this thread. Fictional patient and test mode only.", size: 10.5 },
  ]);

  pdf.heading("2. Watch the Loom: what to look for", { keep: 100 });
  pdf.bullets(d.look, { size: 10.5 });

  pdf.heading("3. Pass it", { keep: 90 });
  pdf.box("success", [
    { text: "Pass when:", font: "bold", size: 10.5, gap: 3 },
    { text: d.pass, size: 10.5 },
  ]);
  pdf.text(`Then tick Drill ${n} on your Shadow page and the next drill unlocks. Already seen them do this in Trello or a Loom? Pass it and move on.`, { size: 10.5, gap: 4 });

  pdf.heading("Not there yet?", { keep: 60 });
  pdf.text("Reply in the thread with the one thing to fix. They record it again the next day; pass it once it's right. Stuck twice on the same drill? Tell your VFDA coach.", { size: 10.5, gap: 8 });
  pdf.text("Fictional patients and test mode only: no real patient information in Slack or Loom. A pass is knowledge only; live phones, kiosk and payments still need their own sign-off.", { size: 9.5, color: muted, gap: 4 });

  return pdf.save();
}
