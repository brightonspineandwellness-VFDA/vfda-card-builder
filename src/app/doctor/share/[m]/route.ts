import { shareCardResponse } from "@/lib/rewards";

// The "mission cleared" share card (PNG) for this doctor's clinic.
export async function GET(_req: Request, ctx: RouteContext<"/doctor/share/[m]">) {
  const { m } = await ctx.params;
  return shareCardResponse(Number(m));
}
