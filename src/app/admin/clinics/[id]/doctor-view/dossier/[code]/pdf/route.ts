import { dossierPdfResponse } from "@/lib/mission2-downloads";

export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/dossier/[code]/pdf">) {
  const { id, code } = await ctx.params;
  return dossierPdfResponse(code, id);
}
