import { welcomeEmailDocxResponse } from "@/lib/mission2-downloads";

export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/welcome-email">) {
  const { id } = await ctx.params;
  return welcomeEmailDocxResponse(id);
}
