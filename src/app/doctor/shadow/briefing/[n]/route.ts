import { briefingPdfResponse } from "@/lib/shadow";

// One Shadow briefing (PDF) for this doctor's clinic.
export const maxDuration = 300;
export async function GET(_req: Request, ctx: RouteContext<"/doctor/shadow/briefing/[n]">) {
  const { n } = await ctx.params;
  return briefingPdfResponse(Number(n));
}
