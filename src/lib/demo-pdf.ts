import "server-only";

// Sample PDFs for the test office's Demo VA results: a quiz report and a call practice report, clearly marked
// as sample data. Real reports come from the quiz app.

import { Pdf } from "@/lib/pdf-kit";

const SAMPLE = "Sample data for VFDA testing. Real reports come from the VA Quiz app.";

const QUIZ_TOPICS = [
  "Logging in to the EHR",
  "Finding a patient's next visit",
  "Trello: reading a card",
  "Trello: moving a card through the lists",
  "EHR and Trello review",
  "Answering the phone",
  "Booking a new patient",
  "Cost and insurance questions",
  "Texting: reminders and missed calls",
  "Phone and text review",
];

export async function demoQuizPdf(n: number): Promise<Uint8Array> {
  const i = Math.min(Math.max(n, 1), 10) - 1;
  const score = [100, 90, 100, 80, 100, 90, 100, 85, 100, 95][i];
  const pdf = await Pdf.create({ title: `Sample quiz report ${i + 1}`, headerTitle: "Quiz report (sample)" });
  pdf.titleBlock(`Quiz ${i + 1}: ${QUIZ_TOPICS[i]}`, `Demo VA · Week ${i < 5 ? 1 : 2} · ${SAMPLE}`, { text: `${score}%`, tone: score >= 90 ? "success" : "warning" });
  pdf.badgeRow([
    { caption: "BEST SCORE", text: `${score}%`, tone: score >= 90 ? "success" : "warning" },
    { caption: "ATTEMPTS", text: i === 3 ? "2" : "1", tone: "neutral" },
    { caption: "RESULT", text: score >= 80 ? "Passed" : "Retake", tone: score >= 80 ? "success" : "danger" },
  ]);
  pdf.heading("What the VA got right");
  pdf.bullets(["Followed the office's steps in order", "Used the office's own wording from the Trello card", "Knew when to send a question to the doctor"]);
  pdf.heading("What to go over with the VA");
  pdf.bullets(score === 100 ? ["Nothing missed on this quiz."] : ["One question missed: when to escalate a billing question. Point them back to the card."]);
  return pdf.save();
}

export async function demoCallPdf(n: number): Promise<Uint8Array> {
  const k = Math.min(Math.max(n, 1), 3);
  const first = (k - 1) * 10 + 1;
  const pdf = await Pdf.create({ title: `Sample call practice report ${k}`, headerTitle: "Call practice report (sample)" });
  pdf.titleBlock(`Report ${k}: practice calls ${first}-${first + 9}`, `Demo VA · ${SAMPLE}`);
  pdf.badgeRow([
    { caption: "AVERAGE SCORE", text: `${[72, 81, 90][k - 1]}%`, tone: k === 3 ? "success" : "warning" },
    { caption: "BOOKED", text: `${[6, 7, 9][k - 1]}/10`, tone: "neutral" },
    { caption: "TREND", text: k === 1 ? "Starting" : "Improving", tone: k === 1 ? "neutral" : "success" },
  ]);
  pdf.heading("Strengths");
  pdf.bullets(["Warm greeting with the office name", "Offered two appointment times", "Confirmed the patient's phone number"]);
  pdf.heading("Work on next");
  pdf.bullets(k === 3 ? ["Keep the insurance answer short and hand off cost questions."] : ["Ask for the booking before explaining prices.", "Slow down when reading back the appointment."]);
  return pdf.save();
}
