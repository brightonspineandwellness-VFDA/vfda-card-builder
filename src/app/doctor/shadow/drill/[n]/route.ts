import { drillPdfResponse } from "@/lib/shadow";

// One Shadow drill's sheet (PDF) for this doctor's clinic.
export const maxDuration = 300;
export async function GET(_req: Request, ctx: RouteContext<"/doctor/shadow/drill/[n]">) {
  const { n } = await ctx.params;
  return drillPdfResponse(Number(n));
}
