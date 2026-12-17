import { cardPdfResponse } from "@/lib/card-pdf-route";

export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/b/[slug]/card/pdf">) {
  const { id, slug } = await ctx.params;
  return cardPdfResponse(slug, id);
}
