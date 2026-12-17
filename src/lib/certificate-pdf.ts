import "server-only";

// The VA's certificate when Shadow is complete: their training badges and the office's cleared operations.

import { rgb } from "pdf-lib";
import { muted, Pdf, SIDE } from "@/lib/pdf-kit";

export type CertificateDoc = {
  vaName: string;
  clinicName: string;
  date: string;
  vaBadges: { name: string; sub: string }[];
  operations: string[];
};

export async function certificatePdf(c: CertificateDoc): Promise<Uint8Array> {
  const pdf = await Pdf.create({
    title: `Certificate - ${c.vaName}`,
    headerTitle: "Virtual Front Desk Academy  ·  Certificate",
    footer: `Virtual Front Desk Academy · ${c.clinicName}`,
  });
  pdf.gap(26);
  pdf.text("CERTIFICATE OF COMPLETION", { font: "bold", size: 12, color: muted, gap: 10 });
  pdf.text(c.vaName, { font: "bold", size: 32, gap: 8 });
  pdf.text(`has completed field training and the first 30 days live at ${c.clinicName}, and is cleared to run the virtual front desk.`, { size: 13, gap: 18 });

  pdf.heading("Badges earned", { keep: 120 });
  for (const b of c.vaBadges) {
    const lh = pdf.lineHeight(11.5);
    pdf.page.drawRectangle({ x: SIDE + 2, y: pdf.y - lh + 2, width: 10, height: 10, color: rgb(0.06, 0.46, 0.43) });
    pdf.text(`${b.name}  ·  ${b.sub.toLowerCase()}`, { size: 11.5, indent: 20, gap: 5 });
  }

  pdf.heading("Operations this office has in place", { keep: 120 });
  pdf.text(c.operations.join("  ·  "), { size: 11, gap: 22 });

  pdf.gap(30);
  // Two signature lines side by side.
  const y = pdf.y;
  for (const [x, label] of [[SIDE, "Doctor"], [SIDE + 270, "VFDA"]] as const) {
    pdf.page.drawLine({ start: { x, y }, end: { x: x + 220, y }, thickness: 0.8, color: muted });
    pdf.page.drawText(label, { x, y: y - 14, size: 10, font: pdf.font("regular"), color: muted });
  }
  pdf.gap(34);
  pdf.text(`Date: ${c.date}`, { size: 10.5, color: muted });
  return pdf.save();
}
