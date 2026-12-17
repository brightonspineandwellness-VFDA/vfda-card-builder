import { inactivityMessage, INACTIVE_DAYS, quietSpell } from "@/lib/inactivity";
import { dmVfda } from "@/lib/notify";
import { loadDoctors } from "@/lib/people";
import { STAGE2_KEYS } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/server";

// Daily (vercel.json): offices still building (Mission 01 or 02 not done) whose doctors haven't signed in
// for 9 days. One private Slack message to VFDA per quiet spell (dmVfda); a new sign-in starts a new spell.
// Vercel calls it with Authorization: Bearer <CRON_SECRET>.

export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
  const db = createAdminClient();
  const { data: clinics, error } = await db.from("clinics").select("id, name, created_at");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const flagged: string[] = [];
  for (const c of (clinics ?? []) as { id: string; name: string; created_at: string }[]) {
    const { data: rows } = await db.from("clinic_steps").select("step_key").eq("clinic_id", c.id);
    const steps = new Set(((rows ?? []) as { step_key: string }[]).map((r) => r.step_key));
    if (STAGE2_KEYS.every((k) => steps.has(k))) continue; // past Mission 02: not watched
    const doctors = await loadDoctors(db, c.id).catch(() => []);
    if (!doctors.length) continue;
    const { last, since, days } = quietSpell(doctors, c.created_at);
    if (days < INACTIVE_DAYS) continue;
    const key = `inactive-flag:${since.slice(0, 19)}`;
    if (steps.has(key)) continue; // already flagged for this quiet spell
    await db.from("clinic_steps").upsert({ clinic_id: c.id, step_key: key }, { onConflict: "clinic_id,step_key", ignoreDuplicates: true });
    await dmVfda(inactivityMessage(c, doctors, days, last));
    flagged.push(c.name);
  }
  return Response.json({ flagged });
}
