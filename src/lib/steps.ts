// Stage 2 (set up & pre-hire) and Stage 3 (hire & onboard): checklists the doctor ticks off on
// the dashboard. Stage 1 is the 7 core cards. Stage 2 opens when every core card is done;
// Stage 3 opens when every Stage 2 step is ticked. Rows live in public.clinic_steps.

import type { Db } from "@/lib/builders";

// name: the code name on the dashboard (Dr. Matt's covert canvas); real: what the step actually is.
export type Step = { key: string; name: string; real?: string };
export type StepGroup = { code: string; name: string; steps: Step[] };

export const STAGE2: StepGroup[] = [
  {
    code: "A",
    name: "Secure Comms",
    steps: [
      { key: "s2-1password", name: "Digital keys to your office", real: "1Password" },
      { key: "s2-slack", name: "Private line to your team", real: "Slack" },
      { key: "s2-connectwise", name: "Remote access to your office computers", real: "ConnectWise" },
    ],
  },
  {
    code: "B",
    name: "Inside Access",
    steps: [
      { key: "s2-scripts", name: "Secret handshake", real: "Phone & text scripts" },
      { key: "s2-texting", name: "Patient messaging keys", real: "Texting platform login & training" },
      { key: "s2-ehr-logins", name: "Records vault keys", real: "EHR logins for training" },
      { key: "s2-using-slack", name: "Back-channel drills", real: "Using Slack" },
      { key: "s2-email", name: "Inbox command", real: "Managing email" },
    ],
  },
  {
    code: "C",
    name: "Final Briefing",
    steps: [
      { key: "s2-csw", name: "Clean transmission", real: "CSW format" },
      { key: "s2-eod", name: "End-of-day debrief", real: "EOD reporting" },
      { key: "s2-decision-wheel", name: "Rules of engagement", real: "Decision wheel" },
      { key: "s2-modules", name: "Advanced clearance", real: "Access to Modules 4 & 5" },
    ],
  },
];

export const HIRE: Step = { key: "s3-hire", name: "We've hired our VA" };
// Field training has no ticks: it shows the VA's quizzes from the quiz app (week 1: EHR and Trello,
// week 2: phone and text), 5 a week. A week is cleared when all 5 of its quizzes are taken.
export const QUIZ_WEEKS = [
  { week: 1, label: "Week 1 · EHR and Trello" },
  { week: 2, label: "Week 2 · Phone and text" },
];
export const QUIZZES_PER_WEEK = 5;

export const STAGE2_KEYS = STAGE2.flatMap((g) => g.steps.map((s) => s.key));
export const STAGE3_KEYS = [HIRE.key];
export const ALL_STEP_KEYS = new Set([...STAGE2_KEYS, ...STAGE3_KEYS]);

export async function getClinicSteps(db: Db, clinicId: string): Promise<Set<string>> {
  const { data, error } = await db.from("clinic_steps").select("step_key").eq("clinic_id", clinicId);
  // Before supabase/add-clinic-steps.sql has run, the dashboard still works (nothing ticked).
  if (error) {
    console.error("clinic_steps:", error.message);
    return new Set();
  }
  return new Set((data ?? []).map((r: { step_key: string }) => r.step_key));
}
