import { shareCardResponse } from "@/lib/rewards";

export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/share/[m]">) {
  const { id, m } = await ctx.params;
  return shareCardResponse(Number(m), id);
}
