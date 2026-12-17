import { briefingPdfResponse } from "@/lib/shadow";

export const maxDuration = 300;
export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/shadow/briefing/[n]">) {
  const { id, n } = await ctx.params;
  return briefingPdfResponse(Number(n), id);
}
