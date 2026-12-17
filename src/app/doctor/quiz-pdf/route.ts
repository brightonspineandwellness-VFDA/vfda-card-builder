import { quizPdfResponse } from "@/lib/quiz-app";

// A call practice report or training session sheet from the quiz app, for this doctor's clinic.
export const maxDuration = 60;
export async function GET(req: Request) {
  return quizPdfResponse(req);
}
