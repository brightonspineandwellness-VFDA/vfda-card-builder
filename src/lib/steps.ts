// Stage 2 (set up & pre-hire) and Stage 3 (hire & onboard): checklists the doctor ticks off on
// the dashboard. Stage 1 is the 7 core cards. Stage 2 opens when every core card is done;
// Stage 3 opens when every Stage 2 step is ticked. Rows live in public.clinic_steps.

import type { Db } from "@/lib/builders";
import type { QuizVa } from "@/lib/quiz-app";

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

// A training week is cleared when a VA has taken all its quizzes; field training when every week is.
export const weekDone = (quizzes: QuizVa[], week: number) => quizzes.some((v) => v.quizzes.filter((q) => q.week === week).length >= QUIZZES_PER_WEEK);
export const fieldTrainingDone = (quizzes: QuizVa[]) => QUIZ_WEEKS.every((w) => weekDone(quizzes, w.week));

// Shadow (Monthly ops, days 1-30): Viktor's VA First 30 Days Show Me Path. One demo a day; the VA posts a Loom in
// the office's EOD Slack channel and the doctor passes it here. Opens when field training is done (all 10 quizzes);
// one day at a time; passing the last day (Day 30 sign-off) completes Shadow. Doctor only.
export const SHADOW: { code: string; name: string; steps: Step[] }[] = [
  {
    code: "1",
    name: "Know the office",
    steps: [
      { key: "sh-01", name: "Day 1 · Practice knowledge" },
      { key: "sh-02", name: "Day 2 · EHR navigation" },
      { key: "sh-03", name: "Day 3 · New patient creation" },
      { key: "sh-04", name: "Day 4 · Intake paperwork" },
      { key: "sh-05", name: "Day 5 · Appointment types" },
    ],
  },
  {
    code: "2",
    name: "Run the day",
    steps: [
      { key: "sh-06", name: "Day 6 · Schedule changes" },
      { key: "sh-07", name: "Day 7 · Patient journey" },
      { key: "sh-08", name: "Day 8 · Trello SOPs" },
      { key: "sh-09", name: "Day 9 · Slack" },
      { key: "sh-10", name: "Day 10 · Daily reporting" },
    ],
  },
  {
    code: "3",
    name: "Protect and run solo",
    steps: [
      { key: "sh-11", name: "Day 11 · Technology access" },
      { key: "sh-12", name: "Day 12 · Privacy" },
      { key: "sh-13", name: "Day 13 · Financial rules" },
      { key: "sh-14", name: "Days 14-15 · Run it solo" },
    ],
  },
  {
    code: "4",
    name: "Prove it, pick what's next",
    steps: [
      { key: "sh-16", name: "Day 16 · Training evidence" },
      { key: "sh-17", name: "Day 17 · Retest day" },
      { key: "sh-18", name: "Days 18-19 · Next-90 preview" },
      { key: "sh-20", name: "Day 20 · Day 30 sign-off" },
    ],
  },
];
export const SHADOW_KEYS = SHADOW.flatMap((w) => w.steps.map((s) => s.key));

export const STAGE2_KEYS = STAGE2.flatMap((g) => g.steps.map((s) => s.key));
export const STAGE3_KEYS = [HIRE.key];
export const ALL_STEP_KEYS = new Set([...STAGE2_KEYS, ...STAGE3_KEYS, ...SHADOW_KEYS]);

export async function getClinicSteps(db: Db, clinicId: string): Promise<Set<string>> {
  const { data, error } = await db.from("clinic_steps").select("step_key").eq("clinic_id", clinicId);
  // Before supabase/add-clinic-steps.sql has run, the dashboard still works (nothing ticked).
  if (error) {
    console.error("clinic_steps:", error.message);
    return new Set();
  }
  return new Set((data ?? []).map((r: { step_key: string }) => r.step_key));
}
