import { cardPdfResponse } from "@/lib/card-pdf-route";

export async function GET(_req: Request, ctx: RouteContext<"/doctor/b/[slug]/card/pdf">) {
  const { slug } = await ctx.params;
  return cardPdfResponse(slug);
}
