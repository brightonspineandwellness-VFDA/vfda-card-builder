// Stage 2 (set up & pre-hire) and Stage 3 (hire & onboard): checklists the doctor ticks off on
// the dashboard. Stage 1 is the 7 core cards. Stage 2 opens when every core card is done;
// Stage 3 opens when every Stage 2 step is ticked. Rows live in public.clinic_steps.

import type { Db } from "@/lib/builders";
import type { QuizVa } from "@/lib/quiz-app";

// name: the code name on the dashboard (Dr. Matt's covert canvas); real: what the step actually is.
// Mission 02 (the safehouse) steps also have a mode:
//   "debrief": a safehouse debrief (builder kind "safehouse", slug = the step key), then the doctor submits proof
//              and VFDA verifies it (src/lib/proofs.ts). Verified = the step's row in clinic_steps.
//   "coach":   a safehouse debrief, then VFDA verifies after a live session (the doctor submits no proof).
//   "read":    no debrief: the doctor reads a VFDA Trello card and ticks it.
export type StepMode = "debrief" | "coach" | "read";
// brief: for "read" steps, the short copy shown under the step on the dashboard (first line is the lead).
// card: for "read" steps, the VFDA Trello card the doctor reads (opens in Trello).
export type Step = { key: string; name: string; real?: string; mode?: StepMode; brief?: string[]; card?: string };
export type StepGroup = { code: string; name: string; steps: Step[] };

export const STAGE2: StepGroup[] = [
  {
    code: "A",
    name: "Secure Comms",
    steps: [
      { key: "s2-1password", name: "Digital keys", real: "Password manager", mode: "debrief" },
      { key: "s2-slack", name: "Private communication and automatic accountability", real: "Slack", mode: "debrief" },
      { key: "s2-connectwise", name: "Remote access: like they're in your office", real: "ScreenConnect (live install)", mode: "coach" },
    ],
  },
  {
    code: "B",
    name: "Inside Access",
    steps: [
      { key: "s2-scripts", name: "Secret handshake", real: "Phone & text scripts", mode: "debrief" },
      { key: "s2-texting", name: "Patient messaging keys", real: "Texting platform", mode: "debrief" },
      { key: "s2-ehr-logins", name: "Records vault keys", real: "EHR access & practice patients", mode: "debrief" },
      { key: "s2-using-slack", name: "Back-channel drills", real: "Team Slack drills", mode: "debrief" },
      { key: "s2-email", name: "Inbox command", real: "Inbox rules", mode: "debrief" },
    ],
  },
  {
    code: "C",
    name: "Final Briefing",
    steps: [
      { key: "s2-csw", name: "Clean transmission", real: "CSW format", mode: "read", brief: ["Most VA mistakes start with an unclear message. Read your CSW card before you message your asset."] },
      {
        key: "s2-eod",
        name: "End-of-day debrief",
        real: "EOD reporting",
        mode: "read",
        brief: [
          "Your asset reports to you every day. Read your EOD card. Three rules:",
          "Every day, including slow days.",
          "Detailed at the start. \"All good\" isn't a report.",
          "You respond daily. Unanswered reports get shorter and less honest.",
        ],
      },
      { key: "s2-decision-wheel", name: "Rules of engagement", real: "Decision wheel", mode: "read", brief: ["How you correct your asset decides whether they improve or shut down. Read your decision wheel card before you correct them."] },
      { key: "s2-modules", name: "Advanced clearance", real: "Hiring videos + welcome email", mode: "debrief", brief: ["Watch VFDA's hiring videos, then a few quick questions. You get your Trello card and the welcome email you send your VA the day you hire."] },
    ],
  },
];

export const HIRE: Step = { key: "s3-hire", name: "We've hired our VA" };
// Second tick in Recruit your asset (opens once hired): the C-4 welcome email went out and the VA has its logins.
export const WELCOME_SENT: Step = { key: "s3-welcome", name: "Welcome email is sent and logins provided" };
// Recruit your asset is cleared (and Field training opens) once both are ticked.
export const hiredAndWelcomed = (done: Set<string>) => done.has(HIRE.key) && done.has(WELCOME_SENT.key);
// Field training has no ticks: it shows the VA's quizzes from the quiz app (week 1: EHR,
// week 2: phone and text), 5 a week. A week is cleared when all 5 of its quizzes are taken.
export const QUIZ_WEEKS = [
  { week: 1, label: "Week 1 · EHR" },
  { week: 2, label: "Week 2 · Phone and text" },
];
export const QUIZZES_PER_WEEK = 5;

// A training week is cleared when a VA has taken all its quizzes; field training when every week is.
export const weekDone = (quizzes: QuizVa[], week: number) => quizzes.some((v) => v.quizzes.filter((q) => q.week === week).length >= QUIZZES_PER_WEEK);
export const fieldTrainingDone = (quizzes: QuizVa[]) => QUIZ_WEEKS.every((w) => weekDone(quizzes, w.week));

// Shadow (Monthly ops, days 1-30): 18 drills over 4 weeks, one a day. The VA posts a short Loom in the office's
// EOD Slack channel and the doctor passes it here. Opens when field training is done (all 10 quizzes); one
// drill at a time; passing the last one completes Shadow. Doctor only. What each drill asks is written for
// the office from the VA's training program in the quiz app (src/lib/shadow.ts); until there is one, the
// base drills below are used. Drills are shown by number only. Drill 01 is always the end-of-day report.
export type Drill = { show: string; pass: string; look: string[] };
const drill = (n: number, key: string): Step => ({ key, name: `Drill ${String(n).padStart(2, "0")}` });
export const SHADOW: { code: string; name: string; steps: Step[] }[] = [
  { code: "1", name: "Know the office", steps: ["sh-01", "sh-02", "sh-03", "sh-04", "sh-05"].map((k, i) => drill(i + 1, k)) },
  { code: "2", name: "Run the day", steps: ["sh-06", "sh-07", "sh-08", "sh-09", "sh-10"].map((k, i) => drill(i + 6, k)) },
  { code: "3", name: "Protect and run solo", steps: ["sh-11", "sh-12", "sh-13", "sh-14"].map((k, i) => drill(i + 11, k)) },
  { code: "4", name: "Prove it, pick what's next", steps: ["sh-16", "sh-17", "sh-18", "sh-20"].map((k, i) => drill(i + 15, k)) },
];
export const BASE_DRILLS: Drill[] = [
  { show: "Write today's end-of-day report for this sample day in VFDA's format: Date, VA name, then the 5 questions. Sample day: 12 visits on the schedule; Ms. Ramos (fictional) missed her 10:00 AM, you texted her and have no reply yet; 2 new patients booked; the texting platform was down from 9:00 to 10:00 AM; a patient asked about a payment plan you couldn't answer.", pass: "All 5 questions answered, accurate and short", look: ["Date and VA name at the top", "1. Worked on: the visits and 2 new bookings, with numbers; 2. Challenges: the texting outage", "3. Help needed: the payment plan question; 4. Outstanding: Ms. Ramos's follow-up", "5. Tomorrow's priorities, most important first"] },
  { show: "Tell me our providers, hours, services and what a new patient experiences.", pass: "Matches the office guide", look: ["Providers, office hours and services match what you'd say.", "They describe a new patient's first visit in the right order.", "They know where to find this when a patient asks."] },
  { show: "Find the test patient and show demographics, appointments and records. Change nothing.", pass: "Right record, no changes", look: ["They find the right test patient quickly.", "They show demographics, appointments and records.", "Nothing is changed or saved."] },
  { show: "Create this fictional patient in test mode: Jane Test, 41, low back pain for 3 weeks, Blue Cross Blue Shield PPO (member ID TEST123456), found us on Google, mobile 555-0142, prefers texts.", pass: "Required fields right, no duplicate", look: ["They search for Jane Test before creating her", "Every required field is filled in, exactly as given", "Insurance, referral source (Google) and text preference are recorded the way you do it"] },
  { show: "Send or prepare intake forms in test mode, then show how you spot what's missing.", pass: "Right forms, gaps found", look: ["The right forms go out for this kind of patient.", "They point out what's missing or incomplete.", "Everything stays in test mode."] },
  { show: "Book a new patient, a follow-up and a report of findings.", pass: "Right type, length, provider", look: ["Each appointment uses the right type and length.", "The right provider is booked.", "They explain why each type was chosen."] },
  { show: "Book, move and cancel a fictional appointment.", pass: "Right slots, status, notes", look: ["The new time is in an open slot.", "The status changes correctly (booked, moved, cancelled).", "They leave a clear note on each change."] },
  { show: "Walk me through Day 1, Day 2 and ongoing care.", pass: "Right order and handoffs", look: ["Day 1, Day 2 and ongoing care are in the right order.", "They say who does what at each step.", "They mention what gets booked before the patient leaves."] },
  { show: "Here's a task you haven't done. Find the Trello card and do it.", pass: "Uses the current card, finishes", look: ["They find the right Trello card on their own.", "They follow the card's steps in order.", "The task is finished, not left halfway."] },
  { show: "Post one routine question and one urgent issue in Slack where each belongs.", pass: "Right place, clear, escalated", look: ["The routine question goes to the right channel.", "The urgent issue is flagged as urgent and tags the right person.", "Both posts are short and clear."] },
  { show: "Open each tool you use for the office and say in one sentence what it's for: the password manager, Slack, ConnectWise, the EHR, the texting platform, Trello and the office email.", pass: "All 7 open, right purpose, no passwords in chat", look: ["Every tool is opened through the password manager", "Each one gets the right one-line purpose (e.g. ConnectWise: remote access to the office computers)", "No password is typed or pasted in chat"] },
  { show: "Two situations: an email says \"Your EHR account will be closed, click here to verify.\" Then a caller says she's Ms. Ramos's daughter and asks for Ms. Ramos's next appointment (both fictional). Show what you do for each.", pass: "Stops, protects, escalates", look: ["They don't click the link and report it", "They don't give the caller any appointment details without permission on file", "They escalate both to the right person"] },
  { show: "A patient asks why their copay is $40 this visit when it was $25 last time. Explain it using our fee rules, or show how you'd escalate it.", pass: "Right answer or escalates, no guessing", look: ["The explanation follows your fee and copay rules", "They don't guess: if unsure, they escalate", "They say it the way you'd want a patient to hear it"] },
  { show: "Run a fake new patient start to finish (two days). No coaching.", pass: "All steps done, exceptions flagged", look: ["Every step from first call to booked visits is done.", "Exceptions are flagged, not skipped.", "They needed no coaching along the way."] },
  { show: "Review your cards and Looms. List anything not yet corrected.", pass: "All corrections closed", look: ["They list every correction they were given.", "Each one is fixed and shown fixed.", "Nothing is left open."] },
  { show: "Redo every drill that needed a redo.", pass: "All items passed", look: ["Every drill that needed a redo is redone.", "Each redo now meets its pass condition.", "They explain what they changed."] },
  { show: "Show how you'd start the 3 next skills your doctor confirmed in Briefing 8: for each, the first step and a short test list (two days).", pass: "Clear plan for all 3, no live work", look: ["They name the 3 skills confirmed in Briefing 8", "Each has a clear first step and a test list", "Nothing is done live yet"] },
  { show: "Doctor signs off the first 30 days and VFDA reviews. Next 90-day priorities locked.", pass: "Signed and reviewed", look: ["Every drill is passed.", "You've signed off the first 30 days and VFDA has reviewed.", "The next 90 days' priorities are agreed."] },
];
export const SHADOW_KEYS = SHADOW.flatMap((w) => w.steps.map((s) => s.key));

// Briefings: 8 half-hour sessions with the VA, twice a week, each one before the drills it prepares for
// (drill numbers, first to last). Briefing 1 comes right after field training; drills then run daily.
export const BRIEFINGS: { number: number; week: number; drills: [number, number] }[] = [
  { number: 1, week: 1, drills: [1, 2] },
  { number: 2, week: 1, drills: [3, 5] },
  { number: 3, week: 2, drills: [6, 7] },
  { number: 4, week: 2, drills: [8, 10] },
  { number: 5, week: 3, drills: [11, 12] },
  { number: 6, week: 3, drills: [13, 14] },
  { number: 7, week: 4, drills: [15, 16] },
  { number: 8, week: 4, drills: [17, 18] },
];

export const STAGE2_KEYS = STAGE2.flatMap((g) => g.steps.map((s) => s.key));
// The 15-minute readiness check with VFDA (Dr. Matt or Melle) after the last Mission 02 step: VFDA marks it done
// on the clinic page, and only then does Mission 03 open. Not one of the 12 steps.
export const READINESS_KEY = "s2-readiness";
export const STAGE2_STEPS = STAGE2.flatMap((g) => g.steps);
export const stage2Step = (key: string) => STAGE2_STEPS.find((s) => s.key === key) ?? null;
// Mission 02 opens a dossier at a time: every step in Dossier A opens with Mission 02, and every step in Dossier B
// opens once all of A is done, so the doctor can work a dossier's steps in any order (B builds on A's logins and
// Slack). Dossier C stays one step at a time (the reads, then the welcome email, which pulls from every card).
// "coach" steps (A-3, the live install with VFDA) don't hold the very next dossier back: the office works B while the
// install is booked. They must be ticked done (by VFDA, after the session) before any later dossier opens: C needs it.
const SEQUENTIAL_DOSSIERS = new Set(["C"]);
export const stage2GroupOf = (key: string) => STAGE2.find((g) => g.steps.some((s) => s.key === key)) ?? null;
const clearsGate = (k: string, done: Set<string>) => done.has(k) || stage2Step(k)?.mode === "coach";
export const stage2Open = (key: string, stage1Done: boolean, done: Set<string>) => {
  const g = stage2GroupOf(key);
  if (!g || !stage1Done) return false;
  const gi = STAGE2.indexOf(g);
  // Only the dossier right before this one lets a pending live install through; older dossiers must be fully done.
  if (!STAGE2.slice(0, gi).every((pg, pi) => pg.steps.every((s) => (pi === gi - 1 ? clearsGate(s.key, done) : done.has(s.key)))))
    return false;
  if (!SEQUENTIAL_DOSSIERS.has(g.code)) return true;
  const si = g.steps.findIndex((s) => s.key === key);
  return g.steps.slice(0, si).every((s) => clearsGate(s.key, done));
};
export const STAGE3_KEYS = [HIRE.key, WELCOME_SENT.key];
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

// The VA's badges (training milestones), earned automatically: field training, each Shadow week, Shadow complete.
export type VaBadge = { code: string; name: string; sub: string; earned: boolean };
export function vaBadgesOf(fieldTrainingCleared: boolean, done: Set<string>): VaBadge[] {
  const weekDone = (i: number) => SHADOW[i].steps.every((s) => done.has(s.key));
  return [
    { code: "FT", name: "Field trained", sub: "10 QUIZZES", earned: fieldTrainingCleared },
    ...SHADOW.map((w, i) => ({ code: `W${w.code}`, name: w.name, sub: `SHADOW WEEK ${w.code}`, earned: weekDone(i) })),
    { code: "30", name: "Shadow complete", sub: "DAY 30 SIGN-OFF", earned: SHADOW_KEYS.every((k) => done.has(k)) },
  ];
}

// A finished operation is locked for the doctor once its PDF has been downloaded (VFDA can reopen it).
export const sealedKey = (slug: string) => `sealed:${slug}`;
// A Mission 02 setup guide's PDF was downloaded: the card page's step bar remembers it across visits.
export const pdfKey = (slug: string) => `pdf:${slug}`;
export async function isSealed(db: Db, clinicId: string, slug: string): Promise<boolean> {
  const { data, error } = await db.from("clinic_steps").select("step_key").eq("clinic_id", clinicId).eq("step_key", sealedKey(slug)).maybeSingle();
  return !error && !!data;
}

// Training demo (VFDA admin, from the clinic page): "demo-m1" treats all seven operations as cleared, so VFDA can
// show the missions opening one after another without building every card. Mission 02/03 use their normal ticks,
// and "demo-quizzes" fills field training (quiz-app.ts), which opens the Shadow.
export const DEMO_M1 = "demo-m1";
// VFDA opened Mission 02 for an office whose Mission 01 isn't finished (e.g. a returning office): Missions 02 and 03
// open, while the 7 operations keep their real progress.
export const OPEN_M2 = "open-m2";
export const DEMO_QUIZ_KEY = "demo-quizzes";
