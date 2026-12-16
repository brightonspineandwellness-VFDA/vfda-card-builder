// Stage 2 (set up & pre-hire) and Stage 3 (hire & onboard): checklists the doctor ticks off on
// the dashboard. Stage 1 is the 7 core cards. Stage 2 opens when every core card is done;
// Stage 3 opens when every Stage 2 step is ticked. Rows live in public.clinic_steps.

import type { Db } from "@/lib/builders";

export type Step = { key: string; name: string };
export type StepGroup = { code: string; name: string; steps: Step[] };

export const STAGE2: StepGroup[] = [
  {
    code: "A",
    name: "Tech setup",
    steps: [
      { key: "s2-1password", name: "1Password" },
      { key: "s2-slack", name: "Slack" },
    ],
  },
  {
    code: "B",
    name: "Systems & logins",
    steps: [
      { key: "s2-connectwise", name: "ConnectWise" },
      { key: "s2-scripts", name: "Phone & text scripts" },
      { key: "s2-texting", name: "Texting platform login & training" },
      { key: "s2-ehr-logins", name: "EHR logins for training" },
      { key: "s2-using-slack", name: "Using Slack" },
      { key: "s2-email", name: "Managing email" },
    ],
  },
  {
    code: "C",
    name: "Pre-hire",
    steps: [
      { key: "s2-csw", name: "CSW format" },
      { key: "s2-eod", name: "EOD reporting" },
      { key: "s2-decision-wheel", name: "Decision wheel" },
      { key: "s2-modules", name: "Access to Modules 4 & 5" },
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
