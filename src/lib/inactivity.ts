import { appUrl } from "@/lib/notify";
import type { DoctorRow } from "@/lib/people";

// Shared by the daily check (/api/cron/inactivity) and the admin "Send test alert" button.
export const INACTIVE_DAYS = 9;

export function quietSpell(doctors: DoctorRow[], clinicCreatedAt: string) {
  const last = doctors.map((d) => d.lastSignIn).filter(Boolean).sort().at(-1) ?? null;
  const since = last ?? clinicCreatedAt;
  const days = Math.floor((Date.now() - new Date(since).getTime()) / 86_400_000);
  return { last, since, days };
}

export function inactivityMessage(clinic: { id: string; name: string }, doctors: DoctorRow[], days: number, last: string | null, test = false) {
  const when = last
    ? `last sign-in ${new Date(last).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}`
    : "never signed in";
  const who = doctors.map((d) => d.full_name || d.email).join(", ") || "no doctor yet";
  return `${test ? "[TEST, sent from admin] " : ""}Inactive office: *${clinic.name}* hasn't signed in for ${days} days (${when}). Still building Missions 01-02. Doctor: ${who}.\n${appUrl()}/admin/clinics/${clinic.id}/doctor-view`;
}
