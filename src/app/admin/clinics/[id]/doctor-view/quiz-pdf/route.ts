import { quizPdfResponse } from "@/lib/quiz-app";

export const maxDuration = 60;
export async function GET(req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/quiz-pdf">) {
  const { id } = await ctx.params;
  return quizPdfResponse(req, id);
}
