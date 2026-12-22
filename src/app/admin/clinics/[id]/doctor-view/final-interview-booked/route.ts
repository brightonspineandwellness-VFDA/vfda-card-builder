import { finalInterviewBooked } from "@/lib/mission2-downloads";

export async function GET(_req: Request, ctx: RouteContext<"/admin/clinics/[id]/doctor-view/final-interview-booked">) {
  const { id } = await ctx.params;
  return finalInterviewBooked(`/admin/clinics/${id}/doctor-view`, id);
}
