import { drillPdfResponse } from "@/lib/shadow";

export const maxDuration = 300;
export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/shadow/drill/[n]">) {
  const { id, n } = await ctx.params;
  return drillPdfResponse(Number(n), id);
}
