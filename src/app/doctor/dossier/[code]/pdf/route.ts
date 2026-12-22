import { dossierPdfResponse } from "@/lib/mission2-downloads";

export async function GET(_req: Request, ctx: RouteContext<"/doctor/dossier/[code]/pdf">) {
  const { code } = await ctx.params;
  return dossierPdfResponse(code);
}
