import "server-only";

// Mission 02 self-checks. After a safehouse debrief's setup PDF, the doctor ticks the step's short sign-off list
// (the same list that's in their PDF). Ticking all of it marks the step done (its row in public.clinic_steps) and
// opens the next step. No uploads, no AI check: the real checks are the 15-minute readiness call with VFDA before
// Mission 03 (READINESS_KEY in src/lib/steps.ts) and the VA's first day.
// Each self-check is also recorded in public.step_proofs (status "verified", the ticked items in fields) so VFDA
// sees when it was done.
// "coach" steps (A-3, the live ScreenConnect install) have no self-check: VFDA marks them done after the session.

import type { Db } from "@/lib/builders";

export type SelfCheck = { intro: string; items: string[] };

const INTRO = "Tick each one once it's really done. Your VFDA coach goes over these with you in your final interview with Dr. Matt before you hire.";

export const SELF_CHECKS: Record<string, SelfCheck> = {
  "s2-1password": {
    intro: INTRO,
    items: [
      "A business password manager is set up (1Password Teams Starter Pack or Business, or another business plan; not Families), with me as owner and a backup admin",
      "A shared vault (or folder) for my VA is created",
      "The must-have logins are in it: EHR, scheduling or booking, texting, phone system and email",
      "Two-factor codes no longer go only to my phone (or I've decided the workaround)",
      "My VA will have their own logins wherever the system allows it",
      "The Digital Keys (password manager) card is on our Trello board",
    ],
  },
  "s2-slack": {
    intro: INTRO,
    items: [
      "Our Slack workspace is on the Pro plan and I'm the owner",
      "Every channel is named (office name)-channel",
      "Internal channels created: front-desk, urgent, schedule-changes, announcements",
      "(office name)-eod-report and (office name)-va-questions are created and shared with VFDA",
      "I accepted VFDA's 4 channel invites",
      "Our communication rules are posted and pinned in announcements",
      "My team is invited and has Slack on their phones",
      "The Slack setup card is on our Trello board",
    ],
  },
  "s2-scripts": {
    intro: INTRO,
    items: [
      "Our office quick facts are correct (new patient price, insurance, hours, booking rules)",
      "I've reviewed every phone and text script (or accept VFDA's version as is)",
      "The \"never say / always route\" list is complete",
      "Our voicemail greeting is recorded or scheduled to record",
      "The Phone & Text Scripts card is on our Trello board",
    ],
  },
  "s2-texting": {
    intro: INTRO,
    items: [
      "Patients are texted only from the office number, never a personal phone",
      "My VA has their own login (or, where the platform can't do that yet, the shared login), saved in our password manager",
      "The shared inbox works (I sent a test text and saw the reply)",
      "Appointment reminders and missed-call text-back are turned on",
      "Our text scripts are loaded as templates",
      "The BAA is signed, and business texting registration is done or started",
      "An after-hours auto-reply is on",
      "The Texting Platform card is on our Trello board",
    ],
  },
  "s2-ehr-logins": {
    intro: `${INTRO} If the EHR company is still creating your VA's user, tick that one once you've asked them.`,
    items: [
      "My VA's EHR user exists with a front desk role (or I've asked the EHR company to create it)",
      "The things my VA shouldn't do are blocked in that role",
      "Practice patients are ready (training mode or TEST patients) with billing off",
      "My VA's EHR login is saved in our password manager",
      "Someone logged in as the VA user once to test it",
      "The EHR Logins card is on our Trello board",
    ],
  },
  "s2-using-slack": {
    intro: INTRO,
    items: [
      "I ran all 5 drills with at least one team member (two different people posted)",
      "Both of our phones got the urgent notification",
      "Questions were answered in threads, and the practice EOD got a reply",
      "The How to Slack card is on our Trello board",
    ],
  },
  "s2-email": {
    intro: INTRO,
    items: [
      "The inbox my VA will run is decided",
      "My answer, archive and escalate lists are right",
      "Escalation contacts are named",
      "My VA's access to the inbox is set up and saved in our password manager",
      "The Inbox Command card is on our Trello board",
    ],
  },
  "s2-modules": {
    intro: `Last step of Mission 02. ${INTRO}`,
    items: ["I asked my VFDA coach for access to the hiring videos, and watched them", "I reviewed my welcome email draft, and my VA's hours and breaks are right", "The Access to Modules 4 and 5 card is on our Trello board"],
  },
};

export type StepRecord = { step_key: string; status: string; review_note: string | null; submitted_at: string };

// The latest record per step for a clinic (self-checks, coach sign-offs, the readiness check).
export async function stepRecords(db: Db, clinicId: string): Promise<Map<string, StepRecord>> {
  const { data, error } = await db
    .from("step_proofs")
    .select("step_key, status, review_note, submitted_at")
    .eq("clinic_id", clinicId)
    .order("submitted_at", { ascending: false });
  if (error) {
    console.error("step_proofs:", error.message);
    return new Map();
  }
  const out = new Map<string, StepRecord>();
  for (const r of (data ?? []) as StepRecord[]) if (!out.has(r.step_key)) out.set(r.step_key, r);
  return out;
}
