import { certificateResponse } from "@/lib/rewards";

export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/shadow/certificate">) {
  const { id } = await ctx.params;
  return certificateResponse(id);
}
